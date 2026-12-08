import { ScanLine, X } from 'lucide-react';
import { useId } from 'react';
import type { MutableRefObject } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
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
  if (!open) return null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      isBusy={isResolving}
      aria-labelledby={titleId}
      className="bg-surface w-full max-w-5xl rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden"
    >
        <div className="p-6 border-b border-border bg-surface-sunken flex justify-between items-start gap-4">
          <div>
            <p className="text-xs font-semibold text-text-subtle">Resolución segura QR</p>
            <h3 id={titleId} className="text-lg font-semibold text-text flex items-center gap-2">
              <ScanLine size={18} /> Escanear activo
            </h3>
          </div>
          <Button
            variant="close"
            size="bare"
            onClick={onClose}
            disabled={isResolving}
            aria-label="Cerrar escáner QR"
          >
            <X size={22} />
          </Button>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-(--radius-card) border border-border bg-surface-sunken p-5 space-y-4">
            <p className="text-xs font-semibold text-text-subtle">Cámara</p>
            {/* Visor de camara: oscuro en ambos temas a proposito, para que mande el
                video y no la superficie. No es un color de tema, de ahi la clase cruda. */}
            {/* eslint-disable-next-line no-restricted-syntax */}
            <div className="aspect-[4/3] bg-slate-900 rounded-(--radius-card) overflow-hidden border border-border">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-center gap-2">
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
            <TextArea
              aria-label="Token QR firmado"
              variant="soft"
              value={manualInput}
              onChange={(e) => onManualInputChange(e.target.value)}
              placeholder="Pega aquí el token mtiqr1 del QR firmado"
              className="w-full h-56 p-4 bg-surface-sunken border border-border rounded-(--radius-card) text-xs font-mono text-text outline-none"
            />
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
              Solo compatible con QR firmado (mtiqr1).
            </p>
          </div>
        </div>
    </ModalDialog>
  );
}
