import React, { useId, useMemo } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { TextArea } from '../ui/TextArea';
import { Field } from '../ui/Field';
import { SLA_POLICY, TICKET_ATTENTION_TYPES, TICKET_STATES } from '../../constants/app';
import { isClosedTicketState } from '../../../shared/ticket-rules.js';
import { isRequesterOnlyRole } from '../../utils/roles';
import type {
  CatalogBranch,
  FormDataState,
  PrioridadTicket,
  TicketAreaCatalogItem,
  TicketAttentionType,
  TicketCategoryCatalogItem,
  TicketEstado,
  TicketRequestType,
  UserSession,
} from '../../types/app';
import { ModalLayout } from './ModalLayout';

function toDateTimeLocalMax(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

interface TicketAssetOption {
  tag: string;
  label: string;
}

interface AssignableUser {
  id: number;
  nombre: string;
  rol: string;
  activo?: boolean;
  departamento?: string;
}

interface TicketAssetContext {
  branchCode: string;
  locationLabel: string;
  locationTokens: string[];
  typeCode: string;
  suggestedArea: string | null;
}

interface TicketFormModalProps {
  isOpen: boolean;
  title: string;
  submitLabel: string;
  formData: FormDataState;
  isSaving: boolean;
  canSubmit: boolean;
  canEdit: boolean;
  activeTicketBranches: CatalogBranch[];
  ticketAreas: TicketAreaCatalogItem[];
  ticketCategories: TicketCategoryCatalogItem[];
  ticketAssetOptions: TicketAssetOption[];
  selectedIssueArea: string;
  issueOptionsForSelectedArea: string[];
  selectedTicketAssetContext: TicketAssetContext | null;
  users: AssignableUser[];
  sessionUser: UserSession | null;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: (updates: Partial<FormDataState>) => void;
  formatTicketBranchFromCatalog: (value?: string) => string;
  formatCargoFromCatalog: (value?: string) => string;
  normalizeTicketAttentionType: (value: unknown) => TicketAttentionType | null;
  formatTicketAttentionType: (value: unknown) => string;
}

export function TicketFormModal({
  isOpen,
  title,
  submitLabel,
  formData,
  isSaving,
  canSubmit,
  canEdit,
  activeTicketBranches,
  ticketAreas,
  ticketCategories,
  ticketAssetOptions,
  selectedIssueArea,
  issueOptionsForSelectedArea,
  selectedTicketAssetContext,
  users,
  sessionUser,
  onClose,
  onSubmit,
  onChange,
  formatTicketBranchFromCatalog,
  formatCargoFromCatalog,
  normalizeTicketAttentionType,
  formatTicketAttentionType,
}: TicketFormModalProps) {
  const assignableUsers = useMemo(
    () => users.filter((user) => (user.rol === 'tecnico' || user.rol === 'admin') && user.activo !== false),
    [users],
  );
  const requesterUsers = useMemo(() => users.filter((user) => user.activo !== false), [users]);
  const selectedRequester = requesterUsers.find((user) => user.id === Number(formData.requesterUserId || sessionUser?.id)) || sessionUser;
  const isRequester = isRequesterOnlyRole(sessionUser?.rol);
  const priority = isRequester ? 'MEDIA' : formData.prioridad || 'MEDIA';
  const isAdmin = sessionUser?.rol === 'admin';
  const isHistorical = isAdmin && !!formData.esHistorico;
  const historicalEstado = formData.estadoHistorico || 'Cerrado';
  const historicalIsClosed = isClosedTicketState(historicalEstado);
  const dateTimeMax = useMemo(() => toDateTimeLocalMax(), []);
  const areaSelectId = useId();
  const categorySelectId = useId();
  const requesterSelectId = useId();
  const creatorNameId = useId();
  const branchNameId = useId();
  const travelRequiredId = useId();
  const historicalToggleId = useId();
  const historicalCreatedAtId = useId();
  const historicalStateId = useId();
  const historicalClosedAtId = useId();
  const requestTypeId = useId();
  const branchSelectId = useId();
  const assetSelectId = useId();
  const attentionSelectId = useId();
  const descriptionId = useId();
  const suggestedIssueId = useId();
  const priorityId = useId();
  const assigneeId = useId();
  const isAssetIncident = (formData.tipoSolicitud || 'INCIDENTE_ACTIVO') === 'INCIDENTE_ACTIVO';

  return (
    <ModalLayout isOpen={isOpen} title={title} onClose={onClose} isBusy={isSaving}>
      <form onSubmit={onSubmit} className="p-6 space-y-4 max-h-[72vh] overflow-y-auto">
        <Field htmlFor={requestTypeId} label="Tipo de solicitud">
          <Select
            id={requestTypeId}
            required
            value={formData.tipoSolicitud || 'INCIDENTE_ACTIVO'}
            onChange={(event) => onChange({
              tipoSolicitud: event.target.value as TicketRequestType,
              ...(event.target.value === 'SOLICITUD_SERVICIO' ? { activoTag: '' } : {}),
            })}
            className="w-full"
          >
            <option value="INCIDENTE_ACTIVO">Incidente de activo</option>
            <option value="SOLICITUD_SERVICIO">Solicitud de servicio</option>
          </Select>
        </Field>
        <Field htmlFor={branchSelectId} label="Sucursal del ticket">
        <Select
          id={branchSelectId}
          required
          className="w-full"
          value={formData.sucursal || ''}
          onChange={(e) => onChange({ sucursal: e.target.value.toUpperCase() })}
        >
          {activeTicketBranches.length === 0 ? (
            <option value="">Sin sucursales configuradas</option>
          ) : (
            activeTicketBranches.map((branch) => (
              <option key={branch.code} value={branch.code}>{branch.code} - {branch.name}</option>
            ))
          )}
        </Select>
        </Field>
        <Field htmlFor={assetSelectId} label={isAssetIncident ? 'Activo afectado' : 'Activo relacionado (opcional)'}>
        <Select
          id={assetSelectId}
          required={isAssetIncident}
          disabled={!formData.sucursal || (isAssetIncident && ticketAssetOptions.length === 0)}
          className="w-full"
          value={formData.activoTag || ''}
          onChange={(e) => onChange({ activoTag: e.target.value.toUpperCase() })}
        >
          <option value="">
            {!formData.sucursal
              ? 'Primero selecciona sucursal...'
              : ticketAssetOptions.length === 0 && isAssetIncident
                ? 'Sin activos registrados en esta sucursal'
                : isAssetIncident
                  ? 'Selecciona el equipo (ej. CAJA 1, IMPRESORA)...'
                  : 'Equipo relacionado (opcional)...'}
          </option>
          {ticketAssetOptions.map((assetOption) => (
            <option key={assetOption.tag} value={assetOption.tag}>
              {assetOption.label}
            </option>
          ))}
        </Select>
        </Field>
        <p className="text-xs text-text-subtle font-semibold">
          Activos en sucursal seleccionada: {ticketAssetOptions.length}{!isAssetIncident ? ' · opcional para servicios' : ''}
        </p>
        {selectedTicketAssetContext && (
          <div className="rounded-(--radius-card) border border-border bg-surface-sunken p-4 space-y-2">
            <p className="text-xs font-semibold text-text-subtle">
              Contexto detectado
            </p>
            <p className="text-xs font-semibold text-text">
              Sucursal: {selectedTicketAssetContext.branchCode || 'N/D'} | Lugar: {selectedTicketAssetContext.locationLabel || 'SIN UBICACION'} | Equipo: {selectedTicketAssetContext.typeCode || 'EQUIPO'}
            </p>
            {selectedTicketAssetContext.suggestedArea && !selectedIssueArea && (
              <p className="text-xs font-semibold text-warning">
                Area sugerida: {selectedTicketAssetContext.suggestedArea}
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field htmlFor={areaSelectId} label="Área afectada">
            <Select
              id={areaSelectId}
              required
              value={formData.areaId || ''}
              onChange={(e) => onChange({ areaId: e.target.value, categoriaId: '', fallaComun: '' })}
              className="w-full"
            >
              <option value="">Selecciona área...</option>
              {ticketAreas.map((area) => (
                <option key={area.id} value={area.id}>{area.nombre}</option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={categorySelectId} label="Categoría">
            <Select
              id={categorySelectId}
              required
              disabled={!formData.areaId || ticketCategories.length === 0}
              value={formData.categoriaId || ''}
              onChange={(e) => onChange({ categoriaId: e.target.value })}
              className="w-full"
            >
              <option value="">{formData.areaId ? 'Selecciona categoría...' : 'Selecciona área primero...'}</option>
              {ticketCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.nombre}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_13rem]">
          {canEdit && (
            <Field htmlFor={attentionSelectId} label="Tipo de atención">
            <Select
              id={attentionSelectId}
              required
              value={formData.atencionTipo || ''}
              onChange={(e) => {
                const value = normalizeTicketAttentionType(e.target.value);
                const traslado =
                  value === 'PRESENCIAL' || value === 'PRESENCIAL_FUERA_DE_HORARIO'
                    ? true
                    : value === 'REMOTO' || value === 'REMOTO_FUERA_DE_HORARIO'
                      ? false
                      : undefined;
                onChange({
                  atencionTipo: value || undefined,
                  ...(traslado !== undefined ? { trasladoRequerido: traslado } : {}),
                });
              }}
              className="w-full"
            >
              <option value="">Tipo de atención...</option>
              {TICKET_ATTENTION_TYPES.map((type) => (
                <option key={`ticket-attention-${type}`} value={type}>{formatTicketAttentionType(type)}</option>
              ))}
            </Select>
            </Field>
          )}
          {canEdit && (
            <label htmlFor={travelRequiredId} className="flex items-center justify-between gap-3 rounded-(--radius-card) border border-border bg-surface-sunken px-4 py-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-text-subtle">
                  Traslado
                </p>
                <p className="text-xs font-semibold text-text">
                  {formData.trasladoRequerido ? 'Sí' : 'No'}
                </p>
              </div>
              <span className="relative inline-flex h-7 w-12 shrink-0">
                <Input variant="plain"
                  id={travelRequiredId}
                  type="checkbox"
                  checked={!!formData.trasladoRequerido}
                  onChange={(e) => onChange({ trasladoRequerido: e.target.checked })}
                  className="peer sr-only"
                />
                <span className="absolute inset-0 rounded-full bg-border-strong transition-colors peer-checked:bg-ok" />
                <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-surface toggle-thumb shadow-sm transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          )}
        </div>
        <Field htmlFor={descriptionId} label="Descripción de la falla">
        <TextArea
          id={descriptionId}
          required
          placeholder="Describe la falla"
          value={formData.descripcion || ''}
          className="w-full h-24"
          onChange={(e) => onChange({ descripcion: e.target.value })}
        />
        </Field>
        <div className="rounded-(--radius-card) border border-border bg-surface-sunken p-4 space-y-3">
          <p className="text-xs font-semibold text-text-subtle">
            Falla sugerida por sucursal y lugar
          </p>
          <Field htmlFor={suggestedIssueId} label="Falla sugerida">
          <Select
            id={suggestedIssueId}
            value={formData.fallaComun || ''}
            disabled={issueOptionsForSelectedArea.length === 0}
            onChange={(e) =>
              onChange({
                fallaComun: e.target.value,
                descripcion: e.target.value,
              })
            }
            className="w-full"
          >
            <option value="">
              {issueOptionsForSelectedArea.length === 0
                ? selectedTicketAssetContext
                  ? 'Sin fallas sugeridas para este contexto'
                  : !selectedIssueArea
                    ? 'Selecciona área o TAG primero'
                    : 'Sin fallas configuradas para esta área'
                : 'Selecciona una falla sugerida...'}
            </option>
            {issueOptionsForSelectedArea.map((issue) => (
              <option key={`${selectedIssueArea}-${issue}`} value={issue}>{issue}</option>
            ))}
          </Select>
          </Field>
        </div>

        {isRequester ? (
          <p className="text-xs text-text-subtle">IT asignará la prioridad al revisar tu reporte.</p>
        ) : (
          <Field htmlFor={priorityId} label="Prioridad">
            <Select
              id={priorityId}
              className="w-full"
              value={priority}
              onChange={(e) => onChange({ prioridad: e.target.value as PrioridadTicket })}
            >
              <option value="MEDIA">Media</option>
              <option value="ALTA">Alta</option>
              <option value="CRITICA">Critica</option>
            </Select>
          </Field>
        )}
        {canEdit ? (
          <Field htmlFor={assigneeId} label="Técnico responsable">
          <Select
            id={assigneeId}
            className="w-full"
            value={formData.asignadoA || ''}
            onChange={(e) => onChange({ asignadoA: e.target.value })}
          >
            <option value="">Asignar técnico...</option>
            {assignableUsers.map((user) => (
              <option key={user.id} value={user.nombre}>{user.nombre}</option>
            ))}
          </Select>
          </Field>
        ) : (
          <div className="w-full p-4 bg-warning-soft border border-warning/30 rounded-(--radius-card) text-xs font-semibold text-warning">
            El ticket se registrará sin asignación inicial.
          </div>
        )}
        <Field htmlFor={requesterSelectId} label="Solicitante">
          {canEdit ? (
            <Select
              id={requesterSelectId}
              required
              value={String(formData.requesterUserId || sessionUser?.id || '')}
              onChange={(event) => onChange({ requesterUserId: Number(event.target.value) })}
              className="w-full"
            >
              {requesterUsers.map((user) => (
                <option key={user.id} value={user.id}>{user.nombre}</option>
              ))}
            </Select>
          ) : (
            <Input id={requesterSelectId} disabled value={sessionUser?.nombre || ''} className="w-full" />
          )}
        </Field>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field htmlFor={creatorNameId} label="Registrado por">
            <Input id={creatorNameId} disabled value={sessionUser?.nombre || ''} className="w-full" />
          </Field>
          <Field htmlFor={branchNameId} label="Sucursal">
            <Input id={branchNameId} disabled value={formatTicketBranchFromCatalog(formData.sucursal)} className="w-full" />
          </Field>
        </div>
        <p className="text-xs text-text-subtle font-semibold">
          Cargo solicitante: {formatCargoFromCatalog(selectedRequester?.departamento)}
        </p>
        <p className="text-xs text-text-subtle font-semibold">
          SLA estimado: {SLA_POLICY[priority]} horas hábiles
        </p>

        {isAdmin && (
          <div className="rounded-(--radius-card) border border-info/30 bg-info-soft p-4 space-y-3">
            <label htmlFor={historicalToggleId} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-info">
                  Registro retroactivo
                </p>
                <p className="text-xs font-semibold text-info">
                  Ticket pasado (histórico)
                </p>
              </div>
              <span className="relative inline-flex h-7 w-12 shrink-0">
                <Input variant="plain"
                  id={historicalToggleId}
                  type="checkbox"
                  checked={!!formData.esHistorico}
                  onChange={(e) =>
                    onChange({
                      esHistorico: e.target.checked,
                      ...(e.target.checked
                        ? { estadoHistorico: formData.estadoHistorico || 'Cerrado' }
                        : {}),
                    })
                  }
                  className="peer sr-only"
                />
                <span className="absolute inset-0 rounded-full bg-border-strong transition-colors peer-checked:bg-info" />
                <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-surface toggle-thumb shadow-sm transition-transform peer-checked:translate-x-5" />
              </span>
            </label>

            {isHistorical && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor={historicalCreatedAtId} className="block text-xs font-medium text-text-muted">
                    Fecha de creación (pasada)
                  </label>
                  <Input
                    id={historicalCreatedAtId}
                    type="datetime-local"
                    required
                    max={dateTimeMax}
                    value={formData.fechaHistorica || ''}
                    onChange={(e) => onChange({ fechaHistorica: e.target.value })}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor={historicalStateId} className="block text-xs font-medium text-text-muted">
                    Estado final
                  </label>
                  <Select
                    id={historicalStateId}
                    value={historicalEstado}
                    onChange={(e) => onChange({ estadoHistorico: e.target.value as TicketEstado })}
                    className="w-full"
                  >
                    {TICKET_STATES.map((state) => (
                      <option key={`hist-estado-${state}`} value={state}>{state}</option>
                    ))}
                  </Select>
                </div>
                {historicalIsClosed && (
                  <div className="space-y-1">
                    <label htmlFor={historicalClosedAtId} className="block text-xs font-medium text-text-muted">
                      {formData.estadoHistorico === 'Resuelto' ? 'Fecha de resolución' : 'Fecha de cierre'}
                    </label>
                    <Input
                      id={historicalClosedAtId}
                      type="datetime-local"
                      required
                      max={dateTimeMax}
                      min={formData.fechaHistorica || undefined}
                      value={formData.fechaCierreHistorica || ''}
                      onChange={(e) => onChange({ fechaCierreHistorica: e.target.value })}
                      className="w-full"
                    />
                  </div>
                )}
                <Field htmlFor={`${historicalClosedAtId}-solution`} label={historicalIsClosed ? 'Solución aplicada (obligatoria)' : 'Comentario histórico (opcional)'}>
                <TextArea
                  id={`${historicalClosedAtId}-solution`}
                  required={historicalIsClosed}
                  maxLength={8000}
                  value={formData.resolucionHistorica || ''}
                  onChange={(e) => onChange({ resolucionHistorica: e.target.value })}
                  className="w-full h-24"
                />
                </Field>
                <p className="text-xs text-info font-semibold">
                  El ticket se registrará con la fecha indicada y quedará marcado como histórico.
                </p>
              </div>
            )}
          </div>
        )}

        <Button variant="primary" size="cta" className="mt-4" disabled={!canSubmit} type="submit">
          <Save size={18} /> {submitLabel}
        </Button>
      </form>
    </ModalLayout>
  );
}

export default TicketFormModal;
