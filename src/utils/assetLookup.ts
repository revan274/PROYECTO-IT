import type { Activo } from '../types/app';
import { extractSignedQrToken } from './qrTokens';

export type AssetScanResult =
  | { kind: 'token'; token: string; assetId: number | null; asset: Activo | null }
  | { kind: 'tag'; asset: Activo }
  | { kind: 'serial'; asset: Activo }
  | { kind: 'unknown'; code: string };

/** Lee el id del payload de un token mtiqr1 SIN verificar la firma. Solo para uso sin conexión. */
export function decodeAssetQrTokenId(token: string): number | null {
  const payload = String(token || '').split('.')[1];
  if (!payload || !/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const parsed = JSON.parse(atob(base64)) as { aid?: unknown };
    const aid = Number(parsed.aid);
    return Number.isSafeInteger(aid) && aid > 0 ? aid : null;
  } catch {
    return null;
  }
}

const key = (value: unknown) => String(value ?? '').trim().toUpperCase();

/** Orden de resolución: token QR firmado → tag exacto → número de serie. */
export function resolveAssetScan(code: string, activos: Activo[]): AssetScanResult {
  const clean = String(code || '').trim();
  const token = extractSignedQrToken(clean);
  if (token) {
    const assetId = decodeAssetQrTokenId(token);
    const asset = assetId === null ? null : activos.find((item) => Number(item.id) === assetId) || null;
    return { kind: 'token', token, assetId, asset };
  }
  const wanted = key(clean);
  if (wanted) {
    const byTag = activos.find((item) => key(item.tag) === wanted);
    if (byTag) return { kind: 'tag', asset: byTag };
    const bySerial = activos.find((item) => key(item.serial) === wanted);
    if (bySerial) return { kind: 'serial', asset: bySerial };
  }
  return { kind: 'unknown', code: clean };
}
