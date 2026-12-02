import { X } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../ui/Button';
import { ModalDialog } from '../ui/ModalDialog';

interface ImportPreviewSummary {
  totalRows: number;
  created: number;
  updated: number;
  skipped: number;
  invalid: number;
}

interface ImportIssueRow {
  rowNumber: number;
  status: string;
  tag?: string;
  reason?: string;
}

interface ImportPreviewModalProps {
  open: boolean;
  fileName: string;
  preview: ImportPreviewSummary;
  localInvalidCount: number;
  issues: ImportIssueRow[];
  isApplying: boolean;
  onClose: () => void;
  onExportIssues: () => void;
  onConfirm: () => void;
}

export function ImportPreviewModal({
  open,
  fileName,
  preview,
  localInvalidCount,
  issues,
  isApplying,
  onClose,
  onExportIssues,
  onConfirm,
}: ImportPreviewModalProps) {
  const titleId = useId();
  if (!open) return null;

  const invalidTotal = Number(preview.invalid || 0) + Number(localInvalidCount || 0);
  const canConfirm = Number(preview.created || 0) + Number(preview.updated || 0) > 0;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      isBusy={isApplying}
      aria-labelledby={titleId}
      className="bg-surface w-full max-w-4xl rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden"
    >
        <div className="p-6 border-b border-border bg-surface-sunken flex justify-between items-start gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-text-subtle">Vista previa (dry-run)</p>
            <h3 id={titleId} className="text-lg font-semibold text-text">{fileName}</h3>
          </div>
          <Button
            variant="close"
            size="bare"
            onClick={onClose}
            disabled={isApplying}
            aria-label="Cerrar vista previa de importación"
          >
            <X size={22} />
          </Button>
        </div>

        <div className="p-6 space-y-6 max-h-[70vh] overflow-auto">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-surface-sunken rounded-(--radius-card) p-4">
              <p className="text-xs font-semibold text-text-subtle">Filas</p>
              <p className="text-xl font-semibold tabular-nums text-text">{preview.totalRows}</p>
            </div>
            <div className="bg-ok-soft rounded-(--radius-card) p-4">
              <p className="text-xs font-semibold text-ok">Nuevos</p>
              <p className="text-xl font-semibold tabular-nums text-ok">{preview.created}</p>
            </div>
            <div className="bg-info-soft rounded-(--radius-card) p-4">
              <p className="text-xs font-semibold text-info">Actualizados</p>
              <p className="text-xl font-semibold tabular-nums text-info">{preview.updated}</p>
            </div>
            <div className="bg-warning-soft rounded-(--radius-card) p-4">
              <p className="text-xs font-semibold text-warning">Omitidos</p>
              <p className="text-xl font-semibold tabular-nums text-warning">{preview.skipped}</p>
            </div>
            <div className="bg-critical-soft rounded-(--radius-card) p-4">
              <p className="text-xs font-semibold text-critical">Inválidos</p>
              <p className="text-xl font-semibold tabular-nums text-critical">{invalidTotal}</p>
            </div>
          </div>

          <div className="border border-border rounded-(--radius-card) overflow-hidden">
            <div className="px-5 py-4 bg-surface-sunken flex justify-between items-center">
              <p className="text-xs font-semibold text-text-muted">Incidencias ({issues.length})</p>
              <Button
                variant="secondary"
                onClick={onExportIssues}
                className="px-3 py-1.5 text-xs"
              >
                Exportar errores CSV
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[600px]">
                <thead className="bg-surface-sunken text-xs font-semibold text-text-subtle">
                  <tr>
                    <th className="px-4 py-3">Fila</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Tag</th>
                    <th className="px-4 py-3">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {issues.slice(0, 120).map((issue, index) => (
                    <tr key={`${issue.status}-${issue.rowNumber}-${index}`}>
                      <td className="px-4 py-3 text-xs font-semibold text-text">{issue.rowNumber}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-text-muted">{issue.status}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-text">{issue.tag || '-'}</td>
                      <td className="px-4 py-3 text-xs font-medium text-text-muted">{issue.reason || '-'}</td>
                    </tr>
                  ))}
                  {issues.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs font-semibold text-text-subtle">
                        Sin incidencias detectadas en el dry-run.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-border bg-surface flex flex-col sm:flex-row justify-end gap-3">
          <Button size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" size="lg" disabled={isApplying || !canConfirm} onClick={onConfirm}>
            {isApplying ? 'Aplicando...' : 'Confirmar importación'}
          </Button>
        </div>
    </ModalDialog>
  );
}
