import React from 'react';
import { Save } from 'lucide-react';
import { ASSET_AREAS } from '../../../shared/asset-identity.js';
import type { CatalogBranch, EstadoActivo, FormDataState } from '../../types/app';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { TextArea } from '../ui/TextArea';
import { ModalLayout } from './ModalLayout';

interface AssetFormModalProps {
  isOpen: boolean;
  title: string;
  submitLabel: string;
  formData: FormDataState;
  isSaving: boolean;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: (updates: Partial<FormDataState>) => void;
  sitios: CatalogBranch[];
}

export function AssetFormModal({
  isOpen,
  title,
  submitLabel,
  formData,
  isSaving,
  canSubmit,
  onClose,
  onSubmit,
  onChange,
  sitios,
}: AssetFormModalProps) {
  const uid = React.useId();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const close = () => {
    setFieldErrors({});
    onClose();
  };
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    const controls = Array.from(event.currentTarget.elements).filter(
      (element): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
        (element instanceof HTMLInputElement ||
          element instanceof HTMLSelectElement ||
          element instanceof HTMLTextAreaElement) &&
        element.willValidate &&
        !element.validity.valid,
    );
    if (controls.length) {
      event.preventDefault();
      setFieldErrors(
        Object.fromEntries(
          controls.map((control) => [
            control.id,
            control.validity.valueMissing ? 'Completa este campo.' : 'Revisa el valor de este campo.',
          ]),
        ),
      );
      queueMicrotask(() => controls[0].focus());
      return;
    }
    setFieldErrors({});
    if (!canSubmit || isSaving) {
      event.preventDefault();
      return;
    }
    return onSubmit(event);
  };
  return (
    <ModalLayout isOpen={isOpen} title={title} onClose={close} isBusy={isSaving} widthClassName="max-w-5xl">
      <form
        noValidate
        aria-busy={isSaving}
        onSubmit={submit}
        onChange={(event) => {
          const control = event.target;
          if (
            (control instanceof HTMLInputElement ||
              control instanceof HTMLSelectElement ||
              control instanceof HTMLTextAreaElement) &&
            control.validity.valid
          ) {
            setFieldErrors((current) => {
              if (!current[control.id]) return current;
              const next = { ...current };
              delete next[control.id];
              return next;
            });
          }
        }}
        className="p-6 space-y-4 max-h-[72vh] overflow-y-auto"
      >
        <div className="space-y-6">
          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <div className="flex justify-between items-center">
              <p className="text-xs font-semibold text-text-subtle">Datos base</p>
              <p className="text-xs font-semibold text-text-subtle">
                Requeridos: Tipo, Marca, Serial, Sitio, Área, Ubicación. El tag se asigna solo si lo dejas vacío.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field
                label="Tag del activo"
                htmlFor={uid + '-field-0'}
                error={fieldErrors[uid + '-field-0']}
                errorId={uid + '-field-0' + '-error'}
              >
                <Input
                  id={uid + '-field-0'}
                  invalid={!!fieldErrors[uid + '-field-0']}
                  aria-describedby={fieldErrors[uid + '-field-0'] ? uid + '-field-0' + '-error' : undefined}
                  aria-label="Tag del activo"
                  placeholder="TAG (automático)"
                  value={formData.tag || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ tag: e.target.value })}
                />
              </Field>
              <Field
                label="ID interno"
                htmlFor={uid + '-field-1'}
                error={fieldErrors[uid + '-field-1']}
                errorId={uid + '-field-1' + '-error'}
              >
                <Input
                  id={uid + '-field-1'}
                  invalid={!!fieldErrors[uid + '-field-1']}
                  aria-describedby={fieldErrors[uid + '-field-1'] ? uid + '-field-1' + '-error' : undefined}
                  aria-label="ID interno"
                  placeholder="ID INTERNO"
                  value={formData.idInterno || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ idInterno: e.target.value })}
                />
              </Field>
              <Field
                label="Serial"
                htmlFor={uid + '-field-2'}
                required
                error={fieldErrors[uid + '-field-2']}
                errorId={uid + '-field-2' + '-error'}
              >
                <Input
                  id={uid + '-field-2'}
                  invalid={!!fieldErrors[uid + '-field-2']}
                  aria-describedby={fieldErrors[uid + '-field-2'] ? uid + '-field-2' + '-error' : undefined}
                  required
                  aria-label="Serial"
                  placeholder="SERIAL *"
                  value={formData.serial || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ serial: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="Sitio"
                htmlFor={uid + '-field-3'}
                required
                error={fieldErrors[uid + '-field-3']}
                errorId={uid + '-field-3' + '-error'}
              >
                <Select
                  id={uid + '-field-3'}
                  invalid={!!fieldErrors[uid + '-field-3']}
                  aria-describedby={fieldErrors[uid + '-field-3'] ? uid + '-field-3' + '-error' : undefined}
                  required
                  aria-label="Sitio"
                  value={formData.sitio || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ sitio: e.target.value })}
                >
                  <option value="">SITIO *</option>
                  {sitios
                    .filter((sitio) => sitio.activo !== false)
                    .map((sitio) => (
                      <option key={sitio.code} value={sitio.code}>{`${sitio.code} - ${sitio.name}`}</option>
                    ))}
                </Select>
              </Field>
              <Field
                label="Área"
                htmlFor={uid + '-field-4'}
                required
                error={fieldErrors[uid + '-field-4']}
                errorId={uid + '-field-4' + '-error'}
              >
                <Select
                  id={uid + '-field-4'}
                  invalid={!!fieldErrors[uid + '-field-4']}
                  aria-describedby={fieldErrors[uid + '-field-4'] ? uid + '-field-4' + '-error' : undefined}
                  required
                  aria-label="Área"
                  value={formData.area || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ area: e.target.value })}
                >
                  <option value="">ÁREA *</option>
                  {ASSET_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field
                label="Tipo de activo"
                htmlFor={uid + '-field-5'}
                required
                error={fieldErrors[uid + '-field-5']}
                errorId={uid + '-field-5' + '-error'}
              >
                <Input
                  id={uid + '-field-5'}
                  invalid={!!fieldErrors[uid + '-field-5']}
                  aria-describedby={fieldErrors[uid + '-field-5'] ? uid + '-field-5' + '-error' : undefined}
                  required
                  aria-label="Tipo de activo"
                  placeholder="TIPO *"
                  value={formData.tipo || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ tipo: e.target.value })}
                />
              </Field>
              <Field
                label="Marca"
                htmlFor={uid + '-field-6'}
                required
                error={fieldErrors[uid + '-field-6']}
                errorId={uid + '-field-6' + '-error'}
              >
                <Input
                  id={uid + '-field-6'}
                  invalid={!!fieldErrors[uid + '-field-6']}
                  aria-describedby={fieldErrors[uid + '-field-6'] ? uid + '-field-6' + '-error' : undefined}
                  required
                  aria-label="Marca"
                  placeholder="MARCA *"
                  value={formData.marca || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ marca: e.target.value })}
                />
              </Field>
              <Field
                label="Modelo"
                htmlFor={uid + '-field-7'}
                error={fieldErrors[uid + '-field-7']}
                errorId={uid + '-field-7' + '-error'}
              >
                <Input
                  id={uid + '-field-7'}
                  invalid={!!fieldErrors[uid + '-field-7']}
                  aria-describedby={fieldErrors[uid + '-field-7'] ? uid + '-field-7' + '-error' : undefined}
                  aria-label="Modelo"
                  placeholder="MODELO"
                  value={formData.modelo || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ modelo: e.target.value })}
                />
              </Field>
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Ubicación y estado</p>
            <div className="space-y-1">
              <Field
                label="Nombre visible para solicitantes"
                htmlFor={uid + '-field-8'}
                error={fieldErrors[uid + '-field-8']}
                errorId={uid + '-field-8' + '-error'}
              >
                <Input
                  id={uid + '-field-8'}
                  invalid={!!fieldErrors[uid + '-field-8']}
                  aria-describedby={fieldErrors[uid + '-field-8'] ? uid + '-field-8' + '-error' : uid + '-name-hint'}
                  aria-label="Nombre visible para solicitantes"
                  placeholder="NOMBRE VISIBLE PARA SOLICITANTES (EJ. CAJA 1, IMPRESORA MOSTRADOR)"
                  value={formData.nombreVisible || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ nombreVisible: e.target.value })}
                />
              </Field>
              <p id={uid + '-name-hint'} className="text-xs text-text-subtle font-semibold">
                Es el nombre que verá el solicitante al levantar el ticket. Si lo dejas vacío se genera automático (ej.
                COMPUTADORA 1).
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field
                label="Ubicación"
                htmlFor={uid + '-field-9'}
                required
                error={fieldErrors[uid + '-field-9']}
                errorId={uid + '-field-9' + '-error'}
              >
                <Input
                  id={uid + '-field-9'}
                  invalid={!!fieldErrors[uid + '-field-9']}
                  aria-describedby={fieldErrors[uid + '-field-9'] ? uid + '-field-9' + '-error' : undefined}
                  required
                  aria-label="Ubicación"
                  placeholder="UBICACION *"
                  value={formData.ubicacion || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ ubicacion: e.target.value })}
                />
              </Field>
              <Field
                label="Departamento"
                htmlFor={uid + '-field-10'}
                error={fieldErrors[uid + '-field-10']}
                errorId={uid + '-field-10' + '-error'}
              >
                <Input
                  id={uid + '-field-10'}
                  invalid={!!fieldErrors[uid + '-field-10']}
                  aria-describedby={fieldErrors[uid + '-field-10'] ? uid + '-field-10' + '-error' : undefined}
                  aria-label="Departamento"
                  placeholder="DEPARTAMENTO"
                  value={formData.departamento || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ departamento: e.target.value })}
                />
              </Field>
              <Field
                label="Responsable"
                htmlFor={uid + '-field-11'}
                error={fieldErrors[uid + '-field-11']}
                errorId={uid + '-field-11' + '-error'}
              >
                <Input
                  id={uid + '-field-11'}
                  invalid={!!fieldErrors[uid + '-field-11']}
                  aria-describedby={fieldErrors[uid + '-field-11'] ? uid + '-field-11' + '-error' : undefined}
                  aria-label="Responsable"
                  placeholder="RESPONSABLE"
                  value={formData.responsable || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ responsable: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="Fecha de compra"
                htmlFor={uid + '-field-12'}
                error={fieldErrors[uid + '-field-12']}
                errorId={uid + '-field-12' + '-error'}
              >
                <Input
                  id={uid + '-field-12'}
                  invalid={!!fieldErrors[uid + '-field-12']}
                  aria-describedby={fieldErrors[uid + '-field-12'] ? uid + '-field-12' + '-error' : undefined}
                  type="date"
                  aria-label="Fecha de compra"
                  value={formData.fechaCompra || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ fechaCompra: e.target.value })}
                />
              </Field>
              <Field
                label="Estado del activo"
                htmlFor={uid + '-field-13'}
                error={fieldErrors[uid + '-field-13']}
                errorId={uid + '-field-13' + '-error'}
              >
                <Select
                  id={uid + '-field-13'}
                  invalid={!!fieldErrors[uid + '-field-13']}
                  aria-describedby={fieldErrors[uid + '-field-13'] ? uid + '-field-13' + '-error' : undefined}
                  aria-label="Estado del activo"
                  value={formData.estado || 'Operativo'}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ estado: e.target.value as EstadoActivo })}
                >
                  <option value="Operativo">Operativo</option>
                  <option value="Falla">Falla</option>
                </Select>
              </Field>
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Red y acceso</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field
                label="Dirección IP"
                htmlFor={uid + '-field-14'}
                error={fieldErrors[uid + '-field-14']}
                errorId={uid + '-field-14' + '-error'}
              >
                <Input
                  id={uid + '-field-14'}
                  invalid={!!fieldErrors[uid + '-field-14']}
                  aria-describedby={fieldErrors[uid + '-field-14'] ? uid + '-field-14' + '-error' : undefined}
                  aria-label="Dirección IP"
                  placeholder="IP ADDRESS"
                  value={formData.ipAddress || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ ipAddress: e.target.value })}
                />
              </Field>
              <Field
                label="Dirección MAC"
                htmlFor={uid + '-field-15'}
                error={fieldErrors[uid + '-field-15']}
                errorId={uid + '-field-15' + '-error'}
              >
                <Input
                  id={uid + '-field-15'}
                  invalid={!!fieldErrors[uid + '-field-15']}
                  aria-describedby={fieldErrors[uid + '-field-15'] ? uid + '-field-15' + '-error' : undefined}
                  aria-label="Dirección MAC"
                  placeholder="MAC ADDRESS"
                  value={formData.macAddress || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ macAddress: e.target.value })}
                />
              </Field>
              <Field
                label="Identificador AnyDesk"
                htmlFor={uid + '-field-16'}
                error={fieldErrors[uid + '-field-16']}
                errorId={uid + '-field-16' + '-error'}
              >
                <Input
                  id={uid + '-field-16'}
                  invalid={!!fieldErrors[uid + '-field-16']}
                  aria-describedby={fieldErrors[uid + '-field-16'] ? uid + '-field-16' + '-error' : undefined}
                  aria-label="Identificador AnyDesk"
                  placeholder="ANYDESK"
                  value={formData.anydesk || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ anydesk: e.target.value })}
                />
              </Field>
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Hardware y ciclo de vida</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Field
                label="Procesador"
                htmlFor={uid + '-field-17'}
                error={fieldErrors[uid + '-field-17']}
                errorId={uid + '-field-17' + '-error'}
              >
                <Input
                  id={uid + '-field-17'}
                  invalid={!!fieldErrors[uid + '-field-17']}
                  aria-describedby={fieldErrors[uid + '-field-17'] ? uid + '-field-17' + '-error' : undefined}
                  aria-label="Procesador"
                  placeholder="CPU"
                  value={formData.cpu || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ cpu: e.target.value })}
                />
              </Field>
              <Field
                label="Memoria RAM"
                htmlFor={uid + '-field-18'}
                error={fieldErrors[uid + '-field-18']}
                errorId={uid + '-field-18' + '-error'}
              >
                <Input
                  id={uid + '-field-18'}
                  invalid={!!fieldErrors[uid + '-field-18']}
                  aria-describedby={fieldErrors[uid + '-field-18'] ? uid + '-field-18' + '-error' : undefined}
                  aria-label="Memoria RAM"
                  placeholder="RAM"
                  value={formData.ram || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ ram: e.target.value })}
                />
              </Field>
              <Field
                label="Tipo de memoria RAM"
                htmlFor={uid + '-field-19'}
                error={fieldErrors[uid + '-field-19']}
                errorId={uid + '-field-19' + '-error'}
              >
                <Input
                  id={uid + '-field-19'}
                  invalid={!!fieldErrors[uid + '-field-19']}
                  aria-describedby={fieldErrors[uid + '-field-19'] ? uid + '-field-19' + '-error' : undefined}
                  aria-label="Tipo de memoria RAM"
                  placeholder="TIPO RAM"
                  value={formData.ramTipo || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ ramTipo: e.target.value })}
                />
              </Field>
              <Field
                label="Capacidad de disco"
                htmlFor={uid + '-field-20'}
                error={fieldErrors[uid + '-field-20']}
                errorId={uid + '-field-20' + '-error'}
              >
                <Input
                  id={uid + '-field-20'}
                  invalid={!!fieldErrors[uid + '-field-20']}
                  aria-describedby={fieldErrors[uid + '-field-20'] ? uid + '-field-20' + '-error' : undefined}
                  aria-label="Capacidad de disco"
                  placeholder="DISCO"
                  value={formData.disco || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ disco: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="Tipo de disco"
                htmlFor={uid + '-field-21'}
                error={fieldErrors[uid + '-field-21']}
                errorId={uid + '-field-21' + '-error'}
              >
                <Input
                  id={uid + '-field-21'}
                  invalid={!!fieldErrors[uid + '-field-21']}
                  aria-describedby={fieldErrors[uid + '-field-21'] ? uid + '-field-21' + '-error' : undefined}
                  aria-label="Tipo de disco"
                  placeholder="TIPO DISCO"
                  value={formData.tipoDisco || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ tipoDisco: e.target.value })}
                />
              </Field>
              <Field
                label="Años de vida"
                htmlFor={uid + '-field-22'}
                error={fieldErrors[uid + '-field-22']}
                errorId={uid + '-field-22' + '-error'}
              >
                <Input
                  id={uid + '-field-22'}
                  invalid={!!fieldErrors[uid + '-field-22']}
                  aria-describedby={fieldErrors[uid + '-field-22'] ? uid + '-field-22' + '-error' : undefined}
                  aria-label="Años de vida"
                  placeholder="ANOS DE VIDA"
                  value={formData.aniosVida || ''}
                  variant="form"
                  className="w-full"
                  onChange={(e) => onChange({ aniosVida: e.target.value })}
                />
              </Field>
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Comentarios</p>
            <Field
              label="Comentarios del activo"
              htmlFor={uid + '-field-23'}
              error={fieldErrors[uid + '-field-23']}
              errorId={uid + '-field-23' + '-error'}
            >
              <TextArea
                id={uid + '-field-23'}
                invalid={!!fieldErrors[uid + '-field-23']}
                aria-describedby={fieldErrors[uid + '-field-23'] ? uid + '-field-23' + '-error' : undefined}
                aria-label="Comentarios del activo"
                variant="form"
                className="w-full h-24"
                placeholder="COMENTARIOS"
                value={formData.comentarios || ''}
                onChange={(e) => onChange({ comentarios: e.target.value })}
              />
            </Field>
          </section>
        </div>

        <Button variant="primary" size="cta" className="mt-4" disabled={!canSubmit} type="submit">
          <Save size={18} /> {submitLabel}
        </Button>
      </form>
    </ModalLayout>
  );
}

export default AssetFormModal;
