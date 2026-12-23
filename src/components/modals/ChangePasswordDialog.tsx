import { useEffect, useId, useRef, useState } from 'react';
import { ModalDialog } from '../ui/ModalDialog';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { panelSkin } from '../ui/panelSkin';
import type { usePasswordActions, PasswordField } from '../../hooks/actions/usePasswordActions';

interface Props { username: string; actions: ReturnType<typeof usePasswordActions> }
const fields: { key: PasswordField; label: string; autocomplete: string }[] = [
  { key: 'currentPassword', label: 'Contraseña actual', autocomplete: 'current-password' },
  { key: 'newPassword', label: 'Nueva contraseña', autocomplete: 'new-password' },
  { key: 'repeatPassword', label: 'Repetir nueva contraseña', autocomplete: 'new-password' },
];
export function ChangePasswordDialog({ username, actions }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const controls = useRef<Partial<Record<PasswordField, HTMLInputElement | null>>>({});
  const { errors, isSending } = actions;
  useEffect(() => {
    if (isSending) return;
    const first = fields.find(({ key }) => errors[key]);
    // Los refs ya reflejan el commit que volvió a habilitar los campos.
    if (first) controls.current[first.key]?.focus();
  }, [errors, isSending]);

  return <ModalDialog open onClose={actions.close} isBusy={actions.isSending}
    aria-labelledby={id + '-title'}
    className={`${panelSkin.solid} text-text w-full max-w-md max-h-[90dvh] overflow-y-auto p-6`}>
    <form noValidate className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      void actions.submit();
    }}>
      <h2 id={id + '-title'} className="text-lg font-semibold">Cambiar contraseña</h2>
      <p className="text-sm text-text-muted">Mínimo 12 caracteres. Una frase larga es fácil de recordar.</p>
      <input type="hidden" autoComplete="username" name="username" value={username} readOnly hidden />
      {fields.map(({ key, label, autocomplete }) => <Field key={key} label={label} htmlFor={id + key}
        error={actions.errors[key] && <span id={id + key + '-error'}>{actions.errors[key]}</span>}>
        <Input id={id + key} name={key} ref={(element) => { controls.current[key] = element; }}
          data-autofocus={key === 'currentPassword' || undefined} type={visible ? 'text' : 'password'} autoComplete={autocomplete} className="w-full"
          value={actions.values[key]} disabled={actions.isSending} invalid={!!actions.errors[key]}
          aria-invalid={!!actions.errors[key]} aria-describedby={actions.errors[key] ? id + key + '-error' : undefined}
          onChange={(event) => actions.setValues((previous) => ({ ...previous, [key]: event.target.value }))} />
      </Field>)}
      <Button variant="plain" aria-pressed={visible} onClick={() => setVisible(!visible)}>Mostrar contraseñas</Button>
      <div className="flex flex-wrap justify-end gap-3">
        <Button onClick={actions.close} disabled={actions.isSending}>Cancelar</Button>
        <Button variant="primary" type="submit" disabled={actions.isSending}>{actions.isSending ? 'Guardando…' : 'Guardar contraseña'}</Button>
      </div>
    </form>
  </ModalDialog>;
}
