import React from 'react';
import { Save } from 'lucide-react';
import { SUPPLY_UNIT_OPTIONS } from '../../constants/app';
import type { FormDataState, InsumoErrors, InsumoField, InsumoTouchedState } from '../../types/app';
import { digitsOnly, preventInvalidIntegerInputKeys } from '../../utils/format';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { ModalLayout } from './ModalLayout';

interface InsumoFormModalProps {
  isOpen: boolean;
  title: string;
  submitLabel: string;
  formData: FormDataState;
  isSaving: boolean;
  canSubmit: boolean;
  insumoTouched: InsumoTouchedState;
  validationErrors: InsumoErrors;
  supplyCategoryOptions: string[];
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: (updates: Partial<FormDataState>) => void;
  onTouchField: (field: InsumoField) => void;
}

export function InsumoFormModal({
  isOpen,
  title,
  submitLabel,
  formData,
  isSaving,
  canSubmit,
  insumoTouched,
  validationErrors,
  supplyCategoryOptions,
  onClose,
  onSubmit,
  onChange,
  onTouchField,
}: InsumoFormModalProps) {
  const uid = React.useId();
  return (
    <ModalLayout isOpen={isOpen} title={title} onClose={onClose} isBusy={isSaving}>
      <form onSubmit={onSubmit} className="p-6 space-y-4 max-h-[72vh] overflow-y-auto">
        <Field
          htmlFor={uid + '-nombre'}
          label="Nombre del insumo"
          required
          errorId={uid + '-nombre' + '-error'}
          error={insumoTouched.nombre ? validationErrors.nombre : null}
        >
          <Input
            variant="soft"
            className="w-full"
            invalid={Boolean(insumoTouched.nombre && validationErrors.nombre)}
            required
            aria-label="Nombre del insumo"
            id={uid + '-nombre'}
            aria-describedby={insumoTouched.nombre && validationErrors.nombre ? uid + '-nombre' + '-error' : undefined}
            data-autofocus
            placeholder="NOMBRE"
            value={formData.nombre || ''}
            onBlur={() => onTouchField('nombre')}
            onChange={(e) => onChange({ nombre: e.target.value })}
          />
        </Field>
        <Field
          htmlFor={uid + '-unidad'}
          label="Unidad del insumo"
          required
          errorId={uid + '-unidad' + '-error'}
          error={insumoTouched.unidad ? validationErrors.unidad : null}
        >
          <>
            <Input
              variant="soft"
              className="w-full"
              invalid={Boolean(insumoTouched.unidad && validationErrors.unidad)}
              required
              aria-label="Unidad del insumo"
              id={uid + '-unidad'}
              aria-describedby={
                insumoTouched.unidad && validationErrors.unidad ? uid + '-unidad' + '-error' : undefined
              }
              placeholder="UNIDAD"
              value={formData.unidad || ''}
              onBlur={() => onTouchField('unidad')}
              onChange={(e) => onChange({ unidad: e.target.value })}
              list={uid + '-unit-options'}
            />
            <datalist id={uid + '-unit-options'}>
              {SUPPLY_UNIT_OPTIONS.map((unidad) => (
                <option key={unidad} value={unidad} />
              ))}
            </datalist>
          </>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field
            htmlFor={uid + '-stock'}
            label="Stock actual"
            required
            errorId={uid + '-stock' + '-error'}
            error={insumoTouched.stock ? validationErrors.stock : null}
          >
            <Input
              variant="soft"
              className="w-full"
              invalid={Boolean(insumoTouched.stock && validationErrors.stock)}
              required
              aria-label="Stock actual"
              id={uid + '-stock'}
              aria-describedby={insumoTouched.stock && validationErrors.stock ? uid + '-stock' + '-error' : undefined}
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="STOCK"
              value={String(formData.stock ?? '')}
              onBlur={() => onTouchField('stock')}
              onKeyDown={preventInvalidIntegerInputKeys}
              onChange={(e) => onChange({ stock: digitsOnly(e.target.value) })}
            />
          </Field>
          <Field
            htmlFor={uid + '-min'}
            label="Stock mínimo"
            required
            errorId={uid + '-min' + '-error'}
            error={insumoTouched.min ? validationErrors.min : null}
          >
            <Input
              variant="soft"
              className="w-full"
              invalid={Boolean(insumoTouched.min && validationErrors.min)}
              required
              aria-label="Stock mínimo"
              id={uid + '-min'}
              aria-describedby={insumoTouched.min && validationErrors.min ? uid + '-min' + '-error' : undefined}
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="MINIMO"
              value={String(formData.min ?? '')}
              onBlur={() => onTouchField('min')}
              onKeyDown={preventInvalidIntegerInputKeys}
              onChange={(e) => onChange({ min: digitsOnly(e.target.value) })}
            />
          </Field>
        </div>
        <Field
          htmlFor={uid + '-categoria'}
          label="Categoría del insumo"
          required
          errorId={uid + '-categoria' + '-error'}
          error={insumoTouched.categoria ? validationErrors.categoria : null}
        >
          <Select
            variant="soft"
            className="w-full"
            invalid={Boolean(insumoTouched.categoria && validationErrors.categoria)}
            required
            aria-label="Categoría del insumo"
            id={uid + '-categoria'}
            aria-describedby={
              insumoTouched.categoria && validationErrors.categoria ? uid + '-categoria' + '-error' : undefined
            }
            value={formData.categoria || ''}
            onBlur={() => onTouchField('categoria')}
            onChange={(e) => onChange({ categoria: e.target.value.toUpperCase() })}
          >
            <option value="" disabled>
              Selecciona categoría...
            </option>
            {supplyCategoryOptions.map((categoria) => (
              <option key={categoria} value={categoria}>
                {categoria}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          htmlFor={uid + '-ubicacion'}
          label="Ubicación del insumo"
          errorId={uid + '-ubicacion' + '-error'}
          error={insumoTouched.ubicacion && validationErrors.ubicacion}
        >
          <Input
            aria-label="Ubicación del insumo"
            id={uid + '-ubicacion'}
            aria-describedby={
              insumoTouched.ubicacion && validationErrors.ubicacion ? uid + '-ubicacion' + '-error' : undefined
            }
            variant="soft"
            className="w-full"
            invalid={Boolean(insumoTouched.ubicacion && validationErrors.ubicacion)}
            placeholder="UBICACION (Opcional)"
            value={formData.ubicacionInsumo || ''}
            onBlur={() => onTouchField('ubicacion')}
            onChange={(e) => onChange({ ubicacionInsumo: e.target.value })}
          />
        </Field>
        <Field
          htmlFor={uid + '-proveedor'}
          label="Proveedor o marca"
          errorId={uid + '-proveedor' + '-error'}
          error={insumoTouched.proveedor && validationErrors.proveedor}
        >
          <Input
            aria-label="Proveedor o marca"
            id={uid + '-proveedor'}
            aria-describedby={
              insumoTouched.proveedor && validationErrors.proveedor ? uid + '-proveedor' + '-error' : undefined
            }
            variant="soft"
            className="w-full"
            invalid={Boolean(insumoTouched.proveedor && validationErrors.proveedor)}
            placeholder="PROVEEDOR / MARCA (Opcional)"
            value={formData.proveedor || ''}
            onBlur={() => onTouchField('proveedor')}
            onChange={(e) => onChange({ proveedor: e.target.value })}
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <Button variant="secondary" size="lg" className="w-full" onClick={onClose} disabled={isSaving}>
            Cancelar
          </Button>
          <Button variant="primary" size="cta" disabled={!canSubmit} type="submit">
            <Save size={18} /> {submitLabel}
          </Button>
        </div>
      </form>
    </ModalLayout>
  );
}

export default InsumoFormModal;
