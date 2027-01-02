import { ScanLine, X } from 'lucide-react';
import { useId } from 'react';
import type { MutableRefObject } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { ModalDialog } from '../ui/ModalDialog';
import { TextArea } from '../ui/TextArea';

interface QrScannerModalProps {
  open: boolean;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  isScannerActive: boolean;
  isCameraSupported: boolean;
  scannerStatus: string;
  manualInput: string;
  isResolving: boolean;
  onClose: () => void;
  onManualInputChange: (value: string) => void;
  onResolve: () => void | Promise<void>;
  onClear: () => void;
}

export function QrScannerModal({
  open,
  videoRef,
  isScannerActive,
  isCameraSupported,
  scannerStatus,
  manualInput,
  isResolving,
  onClose,
  onManualInputChange,
  onResolve,
  onClear,
}: QrScannerModalProps) {
  const titleId = useId();
  const manualInputId = useId();
  if (!open) return null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      isBusy={isResolving}
      aria-labelledby={titleId}
      className="bg-surface w-full max-w-5xl max-h-[calc(100dvh-3rem)] flex flex-col rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden"
    >
        <div className="shrink-0 p-4 sm:p-6 border-b border-border bg-surface-sunken flex justify-between items-start gap-4">
          <div>
            <p className="text-xs font-semibold text-text-subtle">Resolución segura QR</p>
            <h3 id={titleId} className="text-lg font-semibold text-text flex items-center gap-2">
              <ScanLine size={18} aria-hidden="true" /> Escanear activo
            </h3>
          </div>
          <Button
            variant="close"
            size="bare"
            onClick={onClose}
            disabled={isResolving}
            aria-label="Cerrar escáner QR"
            className="min-h-11 min-w-11 shrink-0"
          >
            <X size={22} aria-hidden="true" />
          </Button>
        </div>

        <div className="min-h-0 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 [&_button]:min-h-11">
          <div className="rounded-(--radius-card) border border-border bg-surface-sunken p-5 space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Cámara</p>
            <div className="aspect-[4/3] bg-slate-900 rounded-(--radius-card) overflow-hidden border border-border">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isScannerActive ? 'operativo' : 'baja'}>
                {isScannerActive ? 'Cámara activa' : 'Cámara inactiva'}
              </Badge>
              {!isCameraSupported && (
                <Badge variant="en espera">
                  Sin soporte nativo de scanner
                </Badge>
              )}
            </div>
            <p className="text-xs font-semibold text-text-muted">{scannerStatus}</p>
          </div>

          <div className="rounded-(--radius-card) border border-border bg-surface p-5 space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Resolución manual</p>
            <Field htmlFor={manualInputId} label="Código escaneado">
            <TextArea
              id={manualInputId}
              aria-label="Código escaneado"
              variant="formMuted"
              value={manualInput}
              onChange={(e) => onManualInputChange(e.target.value)}
              onKeyDown={(e) => {
                // Un lector en modo teclado (Urovo) termina cada lectura con Enter.
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!isResolving && manualInput.trim()) void onResolve();
                }
              }}
              placeholder="Escanea o escribe el QR, el tag o el número de serie"
              className="w-full min-h-32 h-40 sm:h-56 resize-y font-mono text-base"
            />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="md"
                disabled={isResolving || !manualInput.trim()}
                onClick={() => void onResolve()}
              >
                {isResolving ? 'Resolviendo...' : 'Resolver QR'}
              </Button>
              <Button size="md" onClick={onClear}>
                Limpiar
              </Button>
            </div>
            <p className="text-xs font-semibold text-text-subtle">
              Acepta el QR firmado (mtiqr1), el tag exacto o el número de serie. Enter resuelve.
            </p>
          </div>
        </div>
    </ModalDialog>
  );
}
