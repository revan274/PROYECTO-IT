import { TicketDetail } from '../tickets/TicketDetail';
import { ticketTransitionTargets } from '../../../shared/ticket-rules.js';
import React from 'react';
import { can } from '../../utils/roles';
import { ChevronDown, ChevronUp, SlidersHorizontal, Inbox, Ticket, Trash2 } from 'lucide-react';
import { TicketFormModal } from '../modals/TicketFormModal';
import { TicketResolutionModal } from '../modals/TicketResolutionModal';
import { TicketWaitModal } from '../modals/TicketWaitModal';
import type { TicketWaitReasonValue } from '../../../shared/ticket-wait-policy.js';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { PageHeading } from '../ui/PageHeading';
import { Pagination } from '../ui/Pagination';
import { FeedbackState } from '../ui/FeedbackState';
import { Panel } from '../ui/Panel';
import { panelSkin } from '../ui/panelSkin';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { formatDateTimeCompact } from '../../utils/format';
import { isTicketClosed, ticketRequiresTravel } from '../../utils/tickets';
import type {
  Activo,
  CatalogBranch,
  FormDataState,
  TicketAttentionType,
  TicketAttachment,
  TicketAreaCatalogItem,
  TicketCategoryCatalogItem,
  TicketEstado,
  TicketItem,
  PrioridadTicket,
  UserItem,
  UserSession,
} from '../../types/app';

type TicketLifecycleFilter = 'TODOS' | 'ABIERTOS' | 'CERRADOS';
type TicketAssignmentFilter = 'TODOS' | 'ASIGNADOS' | 'SIN_ASIGNAR';
type TicketSlaFilter = 'TODOS' | 'VENCIDO' | 'EN_TIEMPO' | 'CUMPLIDO' | 'INCUMPLIDO' | 'NO_EVALUABLE';
type TicketFocusAction = 'ABIERTOS' | 'CRITICA' | 'SIN_ASIGNAR' | 'SLA' | 'EN_PROCESO';
type TicketAttachmentRow = TicketAttachment;
type TicketRow = TicketItem;
type TechnicianOption = Pick<UserItem, 'id' | 'nombre' | 'username' | 'rol' | 'activo' | 'departamento'>;

interface TicketFormModalConfig {
  isOpen: boolean;
  title: string;
  submitLabel: string;
  formData: FormDataState;
  isSaving: boolean;
  canSubmit: boolean;
  activeTicketBranches: CatalogBranch[];
  ticketAreas: TicketAreaCatalogItem[];
  ticketCategories: TicketCategoryCatalogItem[];
  ticketAssetOptions: Array<{ tag: string; label: string }>;
  selectedIssueArea: string;
  issueOptionsForSelectedArea: string[];
  selectedTicketAssetContext: {
    branchCode: string;
    locationLabel: string;
    locationTokens: string[];
    typeCode: string;
    suggestedArea: string | null;
  } | null;
  sessionUser: UserSession | null;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: (updates: Partial<FormDataState>) => void;
}

interface TicketsViewProps {
  canCreateTickets: boolean;
  canCreateComments: boolean;
  canEdit: boolean;
  canRequesterDelete: boolean;
  openTicketsCount: number;
  criticalTicketsCount: number;
  unassignedTicketsCount: number;
  slaExpiredCount: number;
  ticketLifecycleFilter: TicketLifecycleFilter;
  ticketStateFilter: string;
  ticketPriorityFilter: string;
  ticketAssignmentFilter: TicketAssignmentFilter;
  ticketSlaFilter: TicketSlaFilter;
  ticketTechnicianFilter: string;
  ticketBranchFilter: string;
  ticketAreaFilter: string;
  ticketCategoryFilter: string;
  ticketRequesterFilter: string;
  ticketAssetFilter: string;
  ticketDateFrom: string;
  ticketDateTo: string;
  filteredTickets: TicketRow[];
  scopedTicketsCount: number;
  technicians: TechnicianOption[];
  ticketBranches: CatalogBranch[];
  ticketAreas: TicketAreaCatalogItem[];
  ticketCategories: TicketCategoryCatalogItem[];
  ticketAssets: Activo[];
  ticketStates: string[];
  ticketAttentionTypes: TicketAttentionType[];
  ticketAttachmentLoadingId: number | null;
  ticketCommentDrafts: Record<number, string>;
  ticketCommentResponseRequests: Record<number, boolean>;
  ticketInternalNotes: Record<number, boolean>;
  formatTicketBranchFromCatalog: (value?: string) => string;
  formatCargoFromCatalog: (value?: string) => string;
  formatDateTime: (value?: string | null) => string;
  formatBytes: (value?: number) => string;
  normalizeTicketAttentionType: (value: unknown) => TicketAttentionType | null;
  formatTicketAttentionType: (value: unknown) => string;
  getSlaStatus: (ticket: TicketRow) => { label: string; className: string };
  canDeleteTicket: (ticket: TicketRow) => boolean;
  onOpenTicketModal: () => void;
  onApplyTicketFocus: (focus: TicketFocusAction) => void;
  onTicketLifecycleFilterChange: (value: TicketLifecycleFilter) => void;
  onTicketStateFilterChange: (value: string) => void;
  onTicketPriorityFilterChange: (value: string) => void;
  onTicketAssignmentFilterChange: (value: TicketAssignmentFilter) => void;
  onTicketSlaFilterChange: (value: TicketSlaFilter) => void;
  onTicketTechnicianFilterChange: (value: string) => void;
  onTicketBranchFilterChange: (value: string) => void;
  onTicketAreaFilterChange: (value: string) => void;
  onTicketCategoryFilterChange: (value: string) => void;
  onTicketRequesterFilterChange: (value: string) => void;
  onTicketAssetFilterChange: (value: string) => void;
  onTicketDateFromChange: (value: string) => void;
  onTicketDateToChange: (value: string) => void;
  onResetFilters: () => void;
  onStatusChange: (
    ticketId: number,
    estado: TicketEstado,
    motivoEspera?: TicketWaitReasonValue,
  ) => Promise<boolean> | void;
  onPriorityChange: (ticketId: number, prioridad: PrioridadTicket) => void;
  onAttentionChange: (ticketId: number, atencionTipo: TicketAttentionType) => void;
  onTravelChange: (ticketId: number, trasladoRequerido: boolean) => void;
  onAssigneeChange: (ticketId: number, asignadoA: string) => void;
  onViewAsset: (tag: string) => void;
  onResolveTicket: (ticketId: number, solution: string, diagnosis: string) => Promise<boolean>;
  onDeleteTicket: (ticketId: number) => void;
  onUploadAttachment: (ticketId: number, files: FileList | null) => void;
  onDownloadAttachment: (ticketId: number, attachment: TicketAttachmentRow) => void;
  onDeleteAttachment: (ticketId: number, attachment: TicketAttachmentRow) => void;
  onCommentDraftChange: (ticketId: number, value: string) => void;
  onCommentResponseRequestChange: (ticketId: number, value: boolean) => void;
  onInternalNoteChange: (ticketId: number, value: boolean) => void;
  onSaveComment: (ticketId: number) => void;
  onLoadTicketDetail: (ticketId: number) => Promise<TicketItem>;
  ticketFormModal: TicketFormModalConfig;
}

export function TicketsView({
  canCreateTickets,
  canCreateComments,
  canEdit,
  canRequesterDelete,
  openTicketsCount,
  criticalTicketsCount,
  unassignedTicketsCount,
  slaExpiredCount,
  ticketLifecycleFilter,
  ticketStateFilter,
  ticketPriorityFilter,
  ticketAssignmentFilter,
  ticketSlaFilter,
  ticketTechnicianFilter,
  ticketBranchFilter,
  ticketAreaFilter,
  ticketCategoryFilter,
  ticketRequesterFilter,
  ticketAssetFilter,
  ticketDateFrom,
  ticketDateTo,
  filteredTickets,
  scopedTicketsCount,
  technicians,
  ticketBranches,
  ticketAreas,
  ticketCategories,
  ticketAssets,
  ticketStates,
  ticketAttentionTypes,
  ticketAttachmentLoadingId,
  ticketCommentDrafts,
  ticketCommentResponseRequests,
  ticketInternalNotes,
  formatTicketBranchFromCatalog,
  formatCargoFromCatalog,
  formatDateTime,
  formatBytes,
  normalizeTicketAttentionType,
  formatTicketAttentionType,
  getSlaStatus,
  canDeleteTicket,
  onOpenTicketModal,
  onApplyTicketFocus,
  onTicketLifecycleFilterChange,
  onTicketStateFilterChange,
  onTicketPriorityFilterChange,
  onTicketAssignmentFilterChange,
  onTicketSlaFilterChange,
  onTicketTechnicianFilterChange,
  onTicketBranchFilterChange,
  onTicketAreaFilterChange,
  onTicketCategoryFilterChange,
  onTicketRequesterFilterChange,
  onTicketAssetFilterChange,
  onTicketDateFromChange,
  onTicketDateToChange,
  onResetFilters,
  onStatusChange,
  onPriorityChange,
  onAttentionChange,
  onTravelChange,
  onAssigneeChange,
  onViewAsset,
  onResolveTicket,
  onDeleteTicket,
  onUploadAttachment,
  onDownloadAttachment,
  onDeleteAttachment,
  onCommentDraftChange,
  onCommentResponseRequestChange,
  onInternalNoteChange,
  onSaveComment,
  onLoadTicketDetail,
  ticketFormModal,
}: TicketsViewProps) {
  // Los paneles de adjuntos y comentarios nacen plegados: con varios cientos de tickets
  // abiertos a la vez la lista se vuelve imposible de recorrer y monta un campo de texto
  // y uno de archivo por ticket aunque estén vacíos. La fila de acciones no se pliega,
  // porque cambiar estado y asignación desde la lista es el flujo diario del técnico.
  const [resolutionTicketId, setResolutionTicketId] = React.useState<number | null>(null);
  const [waitTicketId, setWaitTicketId] = React.useState<number | null>(null);
  const [expandedTickets, setExpandedTickets] = React.useState<ReadonlySet<string>>(() => new Set());
  const [ticketDetails, setTicketDetails] = React.useState<Record<number, TicketItem>>({});
  const [loadingTicketDetails, setLoadingTicketDetails] = React.useState<ReadonlySet<number>>(() => new Set());
  const [ticketDetailErrors, setTicketDetailErrors] = React.useState<Record<number, string>>({});
  const [ticketPage, setTicketPage] = React.useState(1);
  const [ticketPageSize, setTicketPageSize] = React.useState(20);
  const [showMoreFilters, setShowMoreFilters] = React.useState(false);
  const moreFiltersId = React.useId();
  const filtersId = React.useId();
  const activeMoreFiltersCount = [
    ticketSlaFilter !== 'TODOS',
    ticketTechnicianFilter !== 'TODOS',
    ticketBranchFilter !== 'TODAS',
    ticketAreaFilter !== 'TODAS',
    ticketCategoryFilter !== 'TODAS',
    ticketRequesterFilter !== 'TODOS',
    ticketAssetFilter !== 'TODOS',
    ticketDateFrom !== '',
    ticketDateTo !== '',
  ].filter(Boolean).length;

  const activeFiltersCount =
    activeMoreFiltersCount +
    [
      ticketLifecycleFilter !== 'TODOS',
      ticketStateFilter !== 'TODOS',
      ticketPriorityFilter !== 'TODAS',
      ticketAssignmentFilter !== 'TODOS',
    ].filter(Boolean).length;

  const totalTicketPages = Math.max(1, Math.ceil(filteredTickets.length / ticketPageSize));
  const safeTicketPage = Math.min(ticketPage, totalTicketPages);
  const firstVisibleTicketIndex = (safeTicketPage - 1) * ticketPageSize;
  const visibleTickets = filteredTickets.slice(firstVisibleTicketIndex, firstVisibleTicketIndex + ticketPageSize);

  React.useEffect(() => {
    setTicketPage(1);
  }, [filteredTickets]);

  const loadTicketDetail = React.useCallback(
    async (ticketId: number) => {
      setLoadingTicketDetails((current) => new Set(current).add(ticketId));
      setTicketDetailErrors((current) => {
        const next = { ...current };
        delete next[ticketId];
        return next;
      });
      try {
        const detail = await onLoadTicketDetail(ticketId);
        setTicketDetails((current) => ({ ...current, [ticketId]: detail }));
      } catch {
        setTicketDetailErrors((current) => ({ ...current, [ticketId]: 'No se pudo cargar el detalle completo.' }));
      } finally {
        setLoadingTicketDetails((current) => {
          const next = new Set(current);
          next.delete(ticketId);
          return next;
        });
      }
    },
    [onLoadTicketDetail],
  );

  const summaryRevision = React.useMemo(
    () =>
      filteredTickets
        .map((ticket) =>
          [
            ticket.id,
            ticket.estado,
            ticket.prioridad,
            ticket.asignadoAId ?? ticket.asignadoA,
            ticket.atencionTipo,
            ticket.trasladoRequerido,
            ticket.historialCount,
            ticket.attachmentCount,
            ticket.fechaPrimeraAtencion,
            ticket.fechaResolucion,
            ticket.fechaCierre,
          ].join(':'),
        )
        .join('|'),
    [filteredTickets],
  );
  const previousSummaryRevisionRef = React.useRef(summaryRevision);

  React.useEffect(() => {
    if (previousSummaryRevisionRef.current === summaryRevision) return;
    previousSummaryRevisionRef.current = summaryRevision;
    for (const ticketKey of expandedTickets) {
      void loadTicketDetail(Number(ticketKey));
    }
  }, [expandedTickets, loadTicketDetail, summaryRevision]);

  const toggleTicketDetails = (ticketId: number) => {
    const key = String(ticketId);
    const willExpand = !expandedTickets.has(key);
    setExpandedTickets((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    if (willExpand && !ticketDetails[ticketId] && !loadingTicketDetails.has(ticketId)) {
      void loadTicketDetail(ticketId);
    }
  };

  return (
    <section aria-label="Tickets IT" className="min-w-0 space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <PageHeading eyebrow="Operación y seguimiento" title="Tickets IT" />
        <Button
          variant="primary"
          size="md"
          disabled={!canCreateTickets}
          onClick={onOpenTicketModal}
          className="w-full sm:w-auto"
        >
          Nuevo ticket
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {(
          [
            { focus: 'ABIERTOS', label: 'Abiertos', value: openTicketsCount, dot: 'bg-info', text: 'text-text' },
            {
              focus: 'CRITICA',
              label: 'Críticos',
              value: criticalTicketsCount,
              dot: 'bg-critical',
              text: 'text-critical',
            },
            {
              focus: 'SIN_ASIGNAR',
              label: 'Sin asignar',
              value: unassignedTicketsCount,
              dot: 'bg-warning',
              text: 'text-warning',
            },
            { focus: 'SLA', label: 'SLA vencido', value: slaExpiredCount, dot: 'bg-critical', text: 'text-critical' },
          ] as const
        ).map((card) => (
          <Button
            key={card.focus}
            variant="plain"
            size="bare"
            onClick={() => onApplyTicketFocus(card.focus)}
            className={`${panelSkin.solid} min-w-0 flex-col items-stretch justify-start gap-2 p-4 text-left sm:p-5 hover:border-border-strong`}
          >
            <p className="flex items-center gap-2 text-xs font-medium text-text-subtle">
              {card.value !== 0 && <span className={`h-1.5 w-1.5 rounded-full ${card.dot}`} aria-hidden="true" />}
              {card.label}
            </p>
            <p className={`text-3xl font-semibold tabular-nums ${card.value > 0 ? card.text : 'text-text'}`}>
              {card.value}
            </p>
          </Button>
        ))}
      </div>

      <Panel className="bg-surface-sunken p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-text">Filtrar tickets</h4>
          <span className="text-xs text-text-muted">
            {activeFiltersCount ? `${activeFiltersCount} filtros activos` : 'Todos los tickets accesibles'}
          </span>
        </div>
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field htmlFor={filtersId + '-0'} label="Ciclo de vida">
            <Select
              id={filtersId + '-0'}
              aria-label="Filtrar por ciclo de vida"
              value={ticketLifecycleFilter}
              onChange={(event) => onTicketLifecycleFilterChange(event.target.value as TicketLifecycleFilter)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">Ciclo: todos</option>
              <option value="ABIERTOS">Solo abiertos</option>
              <option value="CERRADOS">Solo cerrados</option>
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-1'} label="Estado">
            <Select
              id={filtersId + '-1'}
              aria-label="Filtrar por estado"
              value={ticketStateFilter}
              onChange={(event) => onTicketStateFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">Estado: todos</option>
              {ticketStates.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-2'} label="Prioridad">
            <Select
              id={filtersId + '-2'}
              aria-label="Filtrar por prioridad"
              value={ticketPriorityFilter}
              onChange={(event) => onTicketPriorityFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODAS">Prioridad: todas</option>
              <option value="MEDIA">Media</option>
              <option value="ALTA">Alta</option>
              <option value="CRITICA">Crítica</option>
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-3'} label="Asignación">
            <Select
              id={filtersId + '-3'}
              aria-label="Filtrar por asignación"
              value={ticketAssignmentFilter}
              onChange={(event) => onTicketAssignmentFilterChange(event.target.value as TicketAssignmentFilter)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">Asignación: todos</option>
              <option value="ASIGNADOS">Solo asignados</option>
              <option value="SIN_ASIGNAR">Sin asignar</option>
            </Select>
          </Field>
          <Button
            aria-expanded={showMoreFilters}
            aria-controls={moreFiltersId}
            onClick={() => setShowMoreFilters((open) => !open)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" /> Más filtros
            {activeMoreFiltersCount > 0 ? ` (${activeMoreFiltersCount})` : ''}
            {showMoreFilters ? (
              <ChevronUp size={14} aria-hidden="true" />
            ) : (
              <ChevronDown size={14} aria-hidden="true" />
            )}
          </Button>
          <Button onClick={() => onApplyTicketFocus('EN_PROCESO')}>Ver en proceso</Button>
          <Button onClick={onResetFilters}>
            Limpiar filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </Button>
        </div>
        <div
          id={moreFiltersId}
          hidden={!showMoreFilters}
          className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-3 [&[hidden]]:hidden"
        >
          <Field htmlFor={filtersId + '-4'} label="SLA">
            <Select
              id={filtersId + '-4'}
              aria-label="Filtrar por SLA"
              value={ticketSlaFilter}
              onChange={(event) => onTicketSlaFilterChange(event.target.value as TicketSlaFilter)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">SLA: todos</option>
              <option value="VENCIDO">Solo vencido</option>
              <option value="EN_TIEMPO">Pendiente en tiempo</option>
              <option value="CUMPLIDO">Resuelto dentro de SLA</option>
              <option value="INCUMPLIDO">Resuelto fuera de SLA</option>
              <option value="NO_EVALUABLE">SLA no evaluable</option>
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-5'} label="Técnico">
            <Select
              id={filtersId + '-5'}
              aria-label="Filtrar por técnico"
              value={ticketTechnicianFilter}
              onChange={(event) => onTicketTechnicianFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">Técnico: todos</option>
              <option value="SIN_ASIGNAR">Técnico: sin asignar</option>
              {technicians
                .filter((user) => user.rol === 'tecnico' || user.rol === 'admin')
                .map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.nombre}
                  </option>
                ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-6'} label="Sucursal">
            <Select
              id={filtersId + '-6'}
              aria-label="Filtrar por sucursal"
              value={ticketBranchFilter}
              onChange={(event) => onTicketBranchFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODAS">Sucursal: todas</option>
              {ticketBranches.map((branch) => (
                <option key={branch.code} value={branch.code}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-7'} label="Área">
            <Select
              id={filtersId + '-7'}
              aria-label="Filtrar por área"
              value={ticketAreaFilter}
              onChange={(event) => onTicketAreaFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODAS">Área: todas</option>
              {ticketAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-8'} label="Categoría">
            <Select
              id={filtersId + '-8'}
              aria-label="Filtrar por categoría"
              value={ticketCategoryFilter}
              onChange={(event) => onTicketCategoryFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODAS">Categoría: todas</option>
              {ticketCategories
                .filter((category) => ticketAreaFilter === 'TODAS' || category.areaId === ticketAreaFilter)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nombre}
                  </option>
                ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-9'} label="Solicitante">
            <Select
              id={filtersId + '-9'}
              aria-label="Filtrar por solicitante"
              value={ticketRequesterFilter}
              onChange={(event) => onTicketRequesterFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">Solicitante: todos</option>
              {technicians.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.nombre} ({user.username})
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-10'} label="Activo">
            <Select
              id={filtersId + '-10'}
              aria-label="Filtrar por activo"
              value={ticketAssetFilter}
              onChange={(event) => onTicketAssetFilterChange(event.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODOS">Activo: todos</option>
              <option value="SIN_ACTIVO">Sin activo</option>
              {ticketAssets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.tag} · {asset.tipo}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={filtersId + '-11'} label="Fecha inicial de creación">
            <Input
              id={filtersId + '-11'}
              aria-label="Fecha inicial de creación"
              type="date"
              variant="filter"
              className="w-full"
              value={ticketDateFrom}
              max={ticketDateTo || undefined}
              onChange={(event) => onTicketDateFromChange(event.target.value)}
            />
          </Field>
          <Field htmlFor={filtersId + '-12'} label="Fecha final de creación">
            <Input
              id={filtersId + '-12'}
              aria-label="Fecha final de creación"
              type="date"
              variant="filter"
              className="w-full"
              value={ticketDateTo}
              min={ticketDateFrom || undefined}
              onChange={(event) => onTicketDateToChange(event.target.value)}
            />
          </Field>
        </div>
        <p className="mt-4 text-sm text-text-muted tabular-nums" role="status" aria-live="polite" aria-atomic="true">
          Mostrando {filteredTickets.length === 0 ? 0 : firstVisibleTicketIndex + 1}–
          {Math.min(firstVisibleTicketIndex + ticketPageSize, filteredTickets.length)} de {filteredTickets.length}{' '}
          filtrados · {scopedTicketsCount} accesibles
        </p>
      </Panel>

      {visibleTickets.map((ticket) => {
        const detailTicket = ticketDetails[ticket.id];
        const attachments = Array.isArray(detailTicket?.attachments) ? detailTicket.attachments : [];
        const timelineEntries = (detailTicket?.historial || []).filter(
          (entry) => entry.interna !== true || can(ticketFormModal.sessionUser?.rol, 'tickets.internalNotes'),
        );
        const attachmentCount = detailTicket ? attachments.length : Math.max(0, Number(ticket.attachmentCount) || 0);
        const historyCount = detailTicket ? timelineEntries.length : Math.max(0, Number(ticket.historialCount) || 0);
        const isExpanded = expandedTickets.has(String(ticket.id));
        const isDetailLoading = loadingTicketDetails.has(ticket.id);
        const detailError = ticketDetailErrors[ticket.id];
        const detailsId = `ticket-detalle-${ticket.id}`;

        return (
          <div
            key={ticket.id}
            className="space-y-6 rounded-(--radius-card) border border-border bg-surface p-4 shadow-(--shadow-card) sm:p-6"
          >
            <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,0.9fr)]">
              <div className="flex min-w-0 items-start gap-4 sm:gap-6">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-(--radius-control) bg-brand-soft text-brand-text sm:h-16 sm:w-16">
                  <Ticket size={28} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  {/* Estado, tipo de atencion y traslado ya se leen (y se editan) en los
                      controles de la derecha; repetirlos aqui como insignia gastaba una fila
                      entera sin anadir nada. Quedan las tres que si son unicas: que ticket es,
                      cuanto corre prisa y cuanto SLA queda. */}
                  <div className="mb-1 flex flex-wrap items-center gap-3">
                    <span className="text-xs font-semibold text-text-muted tabular-nums">#{ticket.id}</span>
                    <Badge variant={ticket.prioridad}>{ticket.prioridad}</Badge>
                    <Badge variant={getSlaStatus(ticket).label}>{getSlaStatus(ticket).label}</Badge>
                  </div>
                  <h4 className="[overflow-wrap:anywhere] text-base font-semibold text-text">
                    {ticket.activoTag || 'Solicitud de servicio'} | {ticket.descripcion}
                  </h4>
                  <p className="mt-1 text-xs text-text-muted">
                    {ticket.areaNombre || 'Clasificación pendiente'}
                    {ticket.categoriaNombre ? ` · ${ticket.categoriaNombre}` : ''}
                  </p>
                  {/* En caja normal y no en mayusculas: son datos que se leen, no etiquetas.
                      "Asignado" vive en el selector de la derecha, asi que no se repite. */}
                  {/* Los metadatos largos se ajustan también en pantallas pequeñas. */}
                  <p className="mt-2 flex flex-wrap gap-x-3 text-xs font-medium text-text-muted">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="text-text-subtle">Sucursal</span>{' '}
                      <span className="font-medium text-text-muted">
                        {formatTicketBranchFromCatalog(ticket.sucursal)}
                      </span>
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="text-text-subtle">Solicitó</span>{' '}
                      <span className="font-medium text-text-muted">{ticket.solicitadoPor || 'N/D'}</span> (
                      {formatCargoFromCatalog(ticket.departamento)})
                    </span>
                    {ticket.createdBy &&
                      ticket.createdByUserId !== (ticket.requesterUserId ?? ticket.solicitadoPorId) && (
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          <span className="text-text-subtle">Registró</span>{' '}
                          <span className="font-medium text-text-muted">{ticket.createdBy}</span>
                        </span>
                      )}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs font-medium text-text-muted tabular-nums">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="text-text-subtle">Creado</span>{' '}
                      <span className="font-medium text-text-muted">
                        {formatDateTimeCompact(ticket.fechaCreacion || ticket.fecha)}
                      </span>
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="text-text-subtle">Límite</span>{' '}
                      <span className="font-medium text-text-muted">{formatDateTimeCompact(ticket.fechaLimite)}</span>
                    </span>
                  </p>
                  {ticket.ultimoComentario && (
                    <p className="mt-2 line-clamp-2 text-xs font-medium text-text-muted">
                      {ticket.ultimoComentarioInterno ? 'Última nota interna:' : 'Último comentario:'}{' '}
                      {ticket.ultimoComentario}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-2">
                <Field htmlFor={`ticket-0-${ticket.id}`} label="Estado">
                  <Select
                    id={`ticket-0-${ticket.id}`}
                    aria-label={`Estado del ticket ${ticket.id}`}
                    disabled={!canEdit || ticket.estado === 'Cancelado' || !!ticket.archivo}
                    value={ticket.estado}
                    onChange={(event) => {
                      if (event.target.value === 'Resuelto') setResolutionTicketId(ticket.id);
                      else if (event.target.value === 'En Espera' && ticket.estado !== 'En Espera')
                        setWaitTicketId(ticket.id);
                      else onStatusChange(ticket.id, event.target.value as TicketEstado);
                    }}
                    variant="filter"
                    className="w-full"
                  >
                    {ticketStates
                      .filter(
                        (state) =>
                          state === ticket.estado ||
                          ticketTransitionTargets(ticket.estado).some((target) => target === state),
                      )
                      .map((state) => (
                        <option key={state} value={state}>
                          {state}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field htmlFor={`ticket-1-${ticket.id}`} label="Prioridad">
                  <Select
                    id={`ticket-1-${ticket.id}`}
                    aria-label={`Prioridad del ticket ${ticket.id}`}
                    disabled={!canEdit || isTicketClosed(ticket) || !!ticket.archivo}
                    value={ticket.prioridad}
                    onChange={(event) => onPriorityChange(ticket.id, event.target.value as PrioridadTicket)}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="MEDIA">Prioridad media</option>
                    <option value="ALTA">Prioridad alta</option>
                    <option value="CRITICA">Prioridad crítica</option>
                  </Select>
                </Field>
                <Field htmlFor={`ticket-2-${ticket.id}`} label="Tipo de atención">
                  <Select
                    id={`ticket-2-${ticket.id}`}
                    aria-label={`Tipo de atención del ticket ${ticket.id}`}
                    disabled={
                      !canEdit || ticket.estado === 'Cerrado' || ticket.estado === 'Cancelado' || !!ticket.archivo
                    }
                    value={normalizeTicketAttentionType(ticket.atencionTipo) || ''}
                    onChange={(event) => {
                      const value = normalizeTicketAttentionType(event.target.value);
                      if (!value) return;
                      onAttentionChange(ticket.id, value);
                    }}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="">Sin definir</option>
                    {ticketAttentionTypes.map((type) => (
                      <option key={type} value={type}>
                        {formatTicketAttentionType(type)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <label
                  htmlFor={`ticket-travel-${ticket.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-(--radius-control) border border-border bg-surface px-4 py-3"
                >
                  <span className="text-xs font-semibold text-text-muted">Requiere traslado</span>
                  <span className="relative inline-flex h-6 w-11 shrink-0">
                    <Input
                      variant="plain"
                      id={`ticket-travel-${ticket.id}`}
                      type="checkbox"
                      disabled={
                        !canEdit || ticket.estado === 'Cerrado' || ticket.estado === 'Cancelado' || !!ticket.archivo
                      }
                      checked={ticketRequiresTravel(ticket)}
                      onChange={(event) => onTravelChange(ticket.id, event.target.checked)}
                      className="peer sr-only"
                    />
                    <span className="absolute inset-0 rounded-full bg-border-strong transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus peer-checked:bg-ok peer-disabled:opacity-50" />
                    <span className="absolute left-1 top-1 h-4 w-4 rounded-full toggle-thumb shadow-sm transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
                <Field htmlFor={`ticket-3-${ticket.id}`} label="Técnico responsable">
                  <Select
                    id={`ticket-3-${ticket.id}`}
                    aria-label={`Técnico responsable del ticket ${ticket.id}`}
                    disabled={
                      !canEdit || ticket.estado === 'Cerrado' || ticket.estado === 'Cancelado' || !!ticket.archivo
                    }
                    value={ticket.asignadoA || ''}
                    onChange={(event) => onAssigneeChange(ticket.id, event.target.value)}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="">Sin asignar</option>
                    {technicians
                      .filter((user) => (user.rol === 'tecnico' || user.rol === 'admin') && user.activo !== false)
                      .map((user) => (
                        <option key={user.id} value={user.nombre}>
                          {user.nombre}
                        </option>
                      ))}
                  </Select>
                </Field>
                {ticket.activoTag && (
                  <Button variant="secondary" size="sm" onClick={() => onViewAsset(ticket.activoTag)}>
                    Ver activo
                  </Button>
                )}
                <Button
                  variant="success"
                  size="sm"
                  disabled={!canEdit || isTicketClosed(ticket) || !!ticket.archivo}
                  onClick={() => setResolutionTicketId(ticket.id)}
                >
                  Resolver
                </Button>
                {(canEdit || canRequesterDelete) && (
                  <Button
                    variant="quietDanger"
                    size="sm"
                    type="button"
                    disabled={!canDeleteTicket(ticket)}
                    onClick={() => onDeleteTicket(ticket.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    {ticket.archivo ? 'Archivado' : isTicketClosed(ticket) ? 'Archivar' : 'Cancelar'}
                  </Button>
                )}
              </div>
            </div>

            <Button
              variant="plain"
              size="bare"
              type="button"
              aria-expanded={isExpanded}
              aria-controls={detailsId}
              onClick={() => toggleTicketDetails(ticket.id)}
              className="flex w-full flex-wrap items-center justify-between gap-3 rounded-(--radius-control) border border-border bg-surface-sunken px-4 py-3 text-xs font-medium tracking-wide text-text-muted hover:bg-surface-hover"
            >
              <span>
                Adjuntos ({attachmentCount}) · Eventos ({historyCount})
              </span>
              <span className="flex items-center gap-2">
                {isExpanded ? 'Ocultar' : 'Ver detalle'}
                {isExpanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
              </span>
            </Button>

            {isExpanded &&
              (isDetailLoading && !detailTicket ? (
                <FeedbackState id={detailsId} kind="loading" title="Cargando detalle completo…" />
              ) : detailError && !detailTicket ? (
                <FeedbackState
                  id={detailsId}
                  kind="error"
                  title="No se pudo cargar el detalle"
                  description={detailError}
                  action={<Button onClick={() => void loadTicketDetail(ticket.id)}>Reintentar</Button>}
                />
              ) : detailTicket ? (
                <TicketDetail
                  ticket={detailTicket}
                  id={detailsId}
                  sessionUser={ticketFormModal.sessionUser}
                  canCreateTickets={canCreateTickets}
                  canCreateComments={canCreateComments}
                  canEdit={canEdit}
                  ticketAttachmentLoadingId={ticketAttachmentLoadingId}
                  ticketCommentDrafts={ticketCommentDrafts}
                  ticketCommentResponseRequests={ticketCommentResponseRequests}
                  ticketInternalNotes={ticketInternalNotes}
                  formatDateTime={formatDateTime}
                  formatBytes={formatBytes}
                  onUploadAttachment={onUploadAttachment}
                  onDownloadAttachment={onDownloadAttachment}
                  onDeleteAttachment={onDeleteAttachment}
                  onCommentDraftChange={onCommentDraftChange}
                  onCommentResponseRequestChange={onCommentResponseRequestChange}
                  onInternalNoteChange={onInternalNoteChange}
                  onSaveComment={onSaveComment}
                />
              ) : null)}
          </div>
        );
      })}

      {filteredTickets.length > 0 && (
        <Panel className="p-4 sm:px-6">
          <Pagination
            label="Paginación de tickets"
            pageSizeLabel="Tickets por página"
            page={safeTicketPage}
            totalPages={totalTicketPages}
            pageSize={ticketPageSize}
            pageSizes={[10, 20, 50]}
            onPageChange={setTicketPage}
            onPageSizeChange={(size) => {
              setTicketPageSize(size);
              setTicketPage(1);
            }}
          />
        </Panel>
      )}

      {filteredTickets.length === 0 && (
        <Panel className="p-4 sm:p-6">
          <EmptyState
            title={scopedTicketsCount === 0 ? 'Aún no hay tickets' : 'Sin coincidencias'}
            description={
              scopedTicketsCount === 0
                ? 'Los tickets que puedas consultar aparecerán aquí.'
                : 'Prueba con otros filtros o límpialos para ver los tickets accesibles.'
            }
            icon={<Inbox size={20} />}
            action={
              activeFiltersCount > 0 ? (
                <Button onClick={onResetFilters}>Limpiar filtros</Button>
              ) : canCreateTickets ? (
                <Button variant="primary" onClick={onOpenTicketModal}>
                  Nuevo ticket
                </Button>
              ) : undefined
            }
          />
        </Panel>
      )}

      {resolutionTicketId !== null && (
        <TicketResolutionModal
          key={resolutionTicketId}
          ticketId={resolutionTicketId}
          onClose={() => setResolutionTicketId(null)}
          onResolve={onResolveTicket}
        />
      )}
      {waitTicketId !== null && (
        <TicketWaitModal
          key={waitTicketId}
          ticketId={waitTicketId}
          onClose={() => setWaitTicketId(null)}
          onApply={async (ticketId, reason) => (await onStatusChange(ticketId, 'En Espera', reason)) !== false}
        />
      )}
      <TicketFormModal
        isOpen={ticketFormModal.isOpen}
        title={ticketFormModal.title}
        submitLabel={ticketFormModal.submitLabel}
        formData={ticketFormModal.formData}
        isSaving={ticketFormModal.isSaving}
        canSubmit={ticketFormModal.canSubmit}
        canEdit={canEdit}
        activeTicketBranches={ticketFormModal.activeTicketBranches}
        ticketAreas={ticketFormModal.ticketAreas}
        ticketCategories={ticketFormModal.ticketCategories}
        ticketAssetOptions={ticketFormModal.ticketAssetOptions}
        selectedIssueArea={ticketFormModal.selectedIssueArea}
        issueOptionsForSelectedArea={ticketFormModal.issueOptionsForSelectedArea}
        selectedTicketAssetContext={ticketFormModal.selectedTicketAssetContext}
        users={technicians}
        sessionUser={ticketFormModal.sessionUser}
        onClose={ticketFormModal.onClose}
        onSubmit={ticketFormModal.onSubmit}
        onChange={ticketFormModal.onChange}
        formatTicketBranchFromCatalog={formatTicketBranchFromCatalog}
        formatCargoFromCatalog={formatCargoFromCatalog}
        normalizeTicketAttentionType={normalizeTicketAttentionType}
        formatTicketAttentionType={formatTicketAttentionType}
      />
    </section>
  );
}
