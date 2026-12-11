import React from 'react';
import { Save } from 'lucide-react';
import { ASSET_AREAS } from '../../../shared/asset-identity.js';
import type { CatalogBranch, EstadoActivo, FormDataState } from '../../types/app';
import { Button } from '../ui/Button';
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
  return (
    <ModalLayout
      isOpen={isOpen}
      title={title}
      onClose={onClose}
      isBusy={isSaving}
      widthClassName="max-w-5xl"
    >
      <form onSubmit={onSubmit} className="p-6 space-y-4 max-h-[72vh] overflow-y-auto">
        <div className="space-y-6">
          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <div className="flex justify-between items-center">
              <p className="text-xs font-semibold text-text-subtle">Datos base</p>
              <p className="text-xs font-semibold text-text-subtle">Requeridos: Tipo, Marca, Serial, Sitio, Área, Ubicación. El tag se asigna solo si lo dejas vacío.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                aria-label="Tag del activo"
                placeholder="TAG (automático)"
                value={formData.tag || ''}
                variant="form"
                onChange={(e) => onChange({ tag: e.target.value })}
              />
              <Input
                aria-label="ID interno"
                placeholder="ID INTERNO"
                value={formData.idInterno || ''}
                variant="form"
                onChange={(e) => onChange({ idInterno: e.target.value })}
              />
              <Input
                required
                aria-label="Serial"
                placeholder="SERIAL *"
                value={formData.serial || ''}
                variant="form"
                onChange={(e) => onChange({ serial: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                required
                aria-label="Sitio"
                value={formData.sitio || ''}
                variant="form"
                onChange={(e) => onChange({ sitio: e.target.value })}
              >
                <option value="">SITIO *</option>
                {sitios.filter((sitio) => sitio.activo !== false).map((sitio) => (
                  <option key={sitio.code} value={sitio.code}>{`${sitio.code} - ${sitio.name}`}</option>
                ))}
              </Select>
              <Select
                required
                aria-label="Área"
                value={formData.area || ''}
                variant="form"
                onChange={(e) => onChange({ area: e.target.value })}
              >
                <option value="">ÁREA *</option>
                {ASSET_AREAS.map((area) => (
                  <option key={area} value={area}>{area}</option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                required
                aria-label="Tipo de activo"
                placeholder="TIPO *"
                value={formData.tipo || ''}
                variant="form"
                onChange={(e) => onChange({ tipo: e.target.value })}
              />
              <Input
                required
                aria-label="Marca"
                placeholder="MARCA *"
                value={formData.marca || ''}
                variant="form"
                onChange={(e) => onChange({ marca: e.target.value })}
              />
              <Input
                aria-label="Modelo"
                placeholder="MODELO"
                value={formData.modelo || ''}
                variant="form"
                onChange={(e) => onChange({ modelo: e.target.value })}
              />
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Ubicación y estado</p>
            <div className="space-y-1">
              <Input
                aria-label="Nombre visible para solicitantes"
                placeholder="NOMBRE VISIBLE PARA SOLICITANTES (EJ. CAJA 1, IMPRESORA MOSTRADOR)"
                value={formData.nombreVisible || ''}
                variant="form" className="w-full"
                onChange={(e) => onChange({ nombreVisible: e.target.value })}
              />
              <p className="text-xs text-text-subtle font-semibold">
                Es el nombre que verá el solicitante al levantar el ticket. Si lo dejas vacío se genera automático (ej. COMPUTADORA 1).
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                required
                aria-label="Ubicación"
                placeholder="UBICACION *"
                value={formData.ubicacion || ''}
                variant="form"
                onChange={(e) => onChange({ ubicacion: e.target.value })}
              />
              <Input
                aria-label="Departamento"
                placeholder="DEPARTAMENTO"
                value={formData.departamento || ''}
                variant="form"
                onChange={(e) => onChange({ departamento: e.target.value })}
              />
              <Input
                aria-label="Responsable"
                placeholder="RESPONSABLE"
                value={formData.responsable || ''}
                variant="form"
                onChange={(e) => onChange({ responsable: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                type="date"
                aria-label="Fecha de compra"
                value={formData.fechaCompra || ''}
                variant="form"
                onChange={(e) => onChange({ fechaCompra: e.target.value })}
              />
              <Select
                aria-label="Estado del activo"
                value={formData.estado || 'Operativo'}
                variant="form"
                onChange={(e) => onChange({ estado: e.target.value as EstadoActivo })}
              >
                <option value="Operativo">Operativo</option>
                <option value="Falla">Falla</option>
              </Select>
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Red y acceso</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                aria-label="Dirección IP"
                placeholder="IP ADDRESS"
                value={formData.ipAddress || ''}
                variant="form"
                onChange={(e) => onChange({ ipAddress: e.target.value })}
              />
              <Input
                aria-label="Dirección MAC"
                placeholder="MAC ADDRESS"
                value={formData.macAddress || ''}
                variant="form"
                onChange={(e) => onChange({ macAddress: e.target.value })}
              />
              <Input
                aria-label="Identificador AnyDesk"
                placeholder="ANYDESK"
                value={formData.anydesk || ''}
                variant="form"
                onChange={(e) => onChange({ anydesk: e.target.value })}
              />
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Hardware y ciclo de vida</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Input
                aria-label="Procesador"
                placeholder="CPU"
                value={formData.cpu || ''}
                variant="form"
                onChange={(e) => onChange({ cpu: e.target.value })}
              />
              <Input
                aria-label="Memoria RAM"
                placeholder="RAM"
                value={formData.ram || ''}
                variant="form"
                onChange={(e) => onChange({ ram: e.target.value })}
              />
              <Input
                aria-label="Tipo de memoria RAM"
                placeholder="TIPO RAM"
                value={formData.ramTipo || ''}
                variant="form"
                onChange={(e) => onChange({ ramTipo: e.target.value })}
              />
              <Input
                aria-label="Capacidad de disco"
                placeholder="DISCO"
                value={formData.disco || ''}
                variant="form"
                onChange={(e) => onChange({ disco: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                aria-label="Tipo de disco"
                placeholder="TIPO DISCO"
                value={formData.tipoDisco || ''}
                variant="form"
                onChange={(e) => onChange({ tipoDisco: e.target.value })}
              />
              <Input
                aria-label="Años de vida"
                placeholder="ANOS DE VIDA"
                value={formData.aniosVida || ''}
                variant="form"
                onChange={(e) => onChange({ aniosVida: e.target.value })}
              />
            </div>
          </section>

          <section className="rounded-(--radius-card) border border-border p-5 bg-surface-sunken space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Comentarios</p>
            <TextArea
              aria-label="Comentarios del activo"
              variant="form"
              className="w-full h-24"
              placeholder="COMENTARIOS"
              value={formData.comentarios || ''}
              onChange={(e) => onChange({ comentarios: e.target.value })}
            />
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
