import express from 'express';
import rateLimit from 'express-rate-limit';
import { leerEnteroDeEntorno } from '../utils/env.js';
import { updateDb, sanitizeUser, verifyUserPassword, createUserPasswordHash } from '../store.js';
import { asNonEmptyString, pushAuditWithContext, getRequestDb } from '../utils/helpers.js';
import { validatePassword } from '../../shared/password-policy.js';

// A fresh limiter/store per endpoint: shared branch IPs never consume login attempts here.
export function createAuthIpLimiter(handler) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: leerEnteroDeEntorno('AUTH_RATE_LIMIT_MAX', { porDefecto: 30, min: 10 }),
    standardHeaders: true, legacyHeaders: false,
    message: { error: 'Demasiados intentos de autenticación. Intenta más tarde.' },
    ...(handler ? { handler } : {}),
  });
}

export function createPasswordRouter(runtime, limiter) {
  const router = express.Router();
  const passwordLimiter = limiter || createAuthIpLimiter(async (req, res) => {
    const retryAfterSec = Math.max(1, Math.ceil(((req.rateLimit?.resetTime?.getTime() || Date.now()) - Date.now()) / 1000));
    await runtime.writeSecurityAudit(req, {
      accion: 'Cambio de Contraseña Fallido', item: req.authUser.username,
      userId: req.authUser.id, resultado: 'error', motivo: 'PASSWORD_CHANGE_IP_LIMIT',
    });
    res.status(429).json({ error: 'Demasiados intentos de autenticación. Intenta más tarde.', retryAfterSec });
  });
  router.patch('/password', runtime.requireAuth, passwordLimiter, async (req, res, next) => {
    const reject = async (status, error, code, extra = {}) => {
      await runtime.writeSecurityAudit(req, {
        accion: 'Cambio de Contraseña Fallido', item: req.authUser.username,
        userId: req.authUser.id, resultado: 'error', motivo: code || 'Entrada inválida',
      });
      return res.status(status).json({ error, ...(code ? { code } : {}), ...extra });
    };
    const rejectShared = () => reject(403, 'Esta cuenta es compartida. Pide a un administrador que cambie la contraseña.', 'SHARED_ACCOUNT');
    try {
      // Antes del throttle y de verificar la contraseña: la respuesta no revela si la actual es correcta.
      if (req.authUser.cuentaCompartida) return rejectShared();
      const key = 'password-change:' + req.authUser.id;
      const throttle = await runtime.getLoginThrottle(req, key);
      if (throttle) return reject(429, 'Demasiados intentos. Intenta más tarde.', 'PASSWORD_CHANGE_THROTTLED', { retryAfterSec: throttle.retryAfterSec });
      if (typeof req.body?.currentPassword !== 'string' || typeof req.body?.newPassword !== 'string') {
        return reject(400, 'Las contraseñas deben ser texto.');
      }
      const currentPassword = asNonEmptyString(req.body.currentPassword);
      const newPassword = asNonEmptyString(req.body.newPassword);
      const policyError = validatePassword(newPassword);
      if (policyError) return reject(400, policyError);
      if (!currentPassword || newPassword === currentPassword || newPassword === req.authUser.username) {
        return reject(400, 'La nueva contraseña debe ser distinta de la actual y del usuario.');
      }
      // Reuse the state authenticated by requireAuth, so a concurrent rotation is a conflict, not a wrong-password error.
      const db = await getRequestDb(req);
      const snapshot = db.users.find((user) => Number(user.id) === Number(req.authUser.id));
      if (!snapshot || snapshot.activo === false || !verifyUserPassword(snapshot, currentPassword)) {
        const failed = await runtime.registerLoginFailure(req, key);
        if (failed.locked) return reject(429, 'Demasiados intentos. Intenta más tarde.', 'PASSWORD_CHANGE_THROTTLED', { retryAfterSec: failed.retryAfterSec });
        return reject(400, 'La contraseña actual es incorrecta.', 'INVALID_CURRENT_PASSWORD');
      }
      // Both costly scrypt operations occur before the global state mutation lock.
      const passwordHash = createUserPasswordHash(newPassword);
      const updated = await updateDb((state) => {
        const user = state.users.find((entry) => Number(entry.id) === Number(req.authUser.id));
        // Un administrador pudo marcarla mientras se calculaba el hash.
        if (user?.cuentaCompartida) return { shared: true };
        if (!user || user.activo === false || user.passwordHash !== snapshot.passwordHash
          || Number(user.authVersion || 0) !== Number(snapshot.authVersion || 0)) return null;
        user.passwordHash = passwordHash;
        delete user.password;
        user.authVersion = Number(user.authVersion || 0) + 1;
        pushAuditWithContext(state, req, {
          accion: 'Cambio de Contraseña', modulo: 'otros', entidad: 'usuario',
          item: user.username, userId: user.id, resultado: 'ok', cantidad: 1,
        });
        return { user: { ...user } };
      });
      if (updated?.shared) return rejectShared();
      if (!updated) return reject(409, 'Tu cuenta cambió durante la operación. Vuelve a intentarlo.', 'PASSWORD_CHANGE_CONFLICT');
      // Once committed, cleanup failures must never turn success into a retryable error.
      try { await runtime.clearLoginFailures(req, key); } catch { /* expiry also clears failures */ }
      try { await runtime.revokeSessionsByUserId(updated.user.id); } catch { /* authVersion invalidates old tokens */ }
      try {
        const token = await runtime.registerSession(updated.user);
        return res.json({ user: sanitizeUser(updated.user), token, loggedAt: new Date().toISOString() });
      } catch {
        return res.json({ passwordChanged: true, token: null });
      }
    } catch (error) { next(error); }
  });
  return router;
}
