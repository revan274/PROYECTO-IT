import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Images, X } from 'lucide-react';
import type { QuickReportDraft } from '../../api/tickets';
import type { QuickReportResult } from '../../hooks/actions/useQuickReportActions';
import type { CatalogBranch, TicketAreaCatalogItem, TicketCategoryCatalogItem } from '../../types/app';
import { compressImage, PHOTO_PROCESSING_ERROR } from '../../utils/imageCompression';
import { ModalLayout } from '../modals/ModalLayout';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { FilterChip } from '../ui/FilterChip';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { TextArea } from '../ui/TextArea';

export interface QuickReportModalProps {
  branches: CatalogBranch[];
  areas: TicketAreaCatalogItem[];
  categories: TicketCategoryCatalogItem[];
  userBranch?: string;
  isSending: boolean;
  onClose: () => void;
  onUseFullForm: () => void;
  onSubmit: (draft: QuickReportDraft, photos: readonly Blob[]) => Promise<QuickReportResult | null>;
  onComplete: (result: QuickReportResult) => void;
}

interface Photo { id: number; blob: Blob; url: string }

export function QuickReportModal({ branches, areas, categories, userBranch, isSending, onClose, onUseFullForm, onSubmit, onComplete }: QuickReportModalProps) {
  const activeBranches = branches.filter((branch) => branch.activo !== false);
  const activeAreas = areas.filter((area) => area.activo !== false);
  const [branch, setBranch] = useState(() => activeBranches.find((item) => item.code === userBranch?.trim().toUpperCase())?.code || activeBranches[0]?.code || '');
  const [description, setDescription] = useState('');
  const [areaId, setAreaId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoError, setPhotoError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const photosRef = useRef<Photo[]>([]);
  const processingRef = useRef(false);
  const live = useRef(true);
  const nextPhotoId = useRef(0);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const id = useId();
  const availableCategories = categories.filter((category) => category.activo !== false && category.areaId === areaId);
  const validArea = activeAreas.some((area) => area.id === areaId);
  const validCategory = validArea && availableCategories.some((category) => category.id === categoryId);
  const validBranch = activeBranches.some((item) => item.code === branch);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      for (const photo of photosRef.current) URL.revokeObjectURL(photo.url);
      photosRef.current = [];
    };
  }, []);

  const addPhotos = async (files: FileList | null) => {
    if (!files || processingRef.current || isSending) return;
    const chosen = Array.from(files);
    const remaining = 3 - photosRef.current.length;
    setPhotoError(chosen.length > remaining ? 'Puedes agregar hasta 3 fotos.' : '');
    processingRef.current = true;
    setProcessing(true);
    try {
      for (const file of chosen.slice(0, remaining)) {
        try {
          const blob = await compressImage(file);
          if (!live.current) return;
          const photo = { id: ++nextPhotoId.current, blob, url: URL.createObjectURL(blob) };
          photosRef.current = [...photosRef.current, photo];
          setPhotos(photosRef.current);
        } catch {
          if (live.current) setPhotoError(PHOTO_PROCESSING_ERROR);
        }
      }
    } finally {
      processingRef.current = false;
      if (live.current) setProcessing(false);
    }
  };

  const removePhoto = (photo: Photo) => {
    URL.revokeObjectURL(photo.url);
    photosRef.current = photosRef.current.filter((item) => item.id !== photo.id);
    setPhotos(photosRef.current);
  };

  return (
    <ModalLayout isOpen title="Reportar un problema" onClose={onClose} isBusy={isSending}
      widthClassName="max-w-lg max-h-[calc(100dvh-3rem)] overflow-y-auto" closeButtonClassName="min-h-11 min-w-11">
      <form noValidate className="space-y-5 p-4 text-text sm:p-6" onSubmit={async (event) => {
        event.preventDefault();
        if (isSending || processingRef.current) return;
        setAttempted(true);
        if (description.trim().length < 10 || !validArea || !validCategory || !validBranch) return;
        const result = await onSubmit({ descripcion: description.trim(), areaId, categoriaId: categoryId, sucursal: branch }, photosRef.current.map((photo) => photo.blob));
        if (result && live.current) onComplete(result);
      }}>
        <section aria-label="Fotos opcionales" className="space-y-3">
          <p className="text-sm font-medium">Foto <span className="text-text-subtle">(opcional, hasta 3)</span></p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button className="min-h-11" disabled={processing || isSending || photos.length >= 3} onClick={() => camera.current?.click()}><Camera size={18} aria-hidden="true" />Tomar foto</Button>
            <Button className="min-h-11" disabled={processing || isSending || photos.length >= 3} onClick={() => gallery.current?.click()}><Images size={18} aria-hidden="true" />Elegir de la galería</Button>
          </div>
          <Input variant="plain" ref={camera} type="file" accept="image/*" capture="environment" aria-label="Foto desde la cámara" tabIndex={-1} className="sr-only"
            disabled={isSending || processing} onChange={(event) => { void addPhotos(event.target.files); event.currentTarget.value = ''; }} />
          <Input variant="plain" ref={gallery} type="file" accept="image/*" multiple aria-label="Fotos desde la galería" tabIndex={-1} className="sr-only"
            disabled={isSending || processing} onChange={(event) => { void addPhotos(event.target.files); event.currentTarget.value = ''; }} />
          {processing && <p role="status" className="text-sm text-text-muted">Procesando fotos…</p>}
          {photoError && <p role="alert" className="text-sm text-critical">{photoError}</p>}
          <div className="flex flex-wrap gap-3">
            {photos.map((photo, index) => <figure key={photo.id} className="relative pt-3 pr-3">
              <img src={photo.url} alt={`Foto ${index + 1}`} className="h-24 w-24 rounded-control object-cover" />
              <Button variant="secondary" size="icon" aria-label={`Quitar foto ${index + 1}`} className="absolute top-0 right-0 min-h-11 min-w-11" disabled={isSending} onClick={() => removePhoto(photo)}><X size={18} aria-hidden="true" /></Button>
            </figure>)}
          </div>
        </section>
        <Field label="¿Qué está pasando?" htmlFor={`${id}-description`} error={attempted && description.trim().length < 10 ? 'Describe el problema con al menos 10 caracteres.' : undefined}>
          <TextArea id={`${id}-description`} required minLength={10} rows={3} className="w-full min-h-24" value={description} disabled={isSending}
            invalid={attempted && description.trim().length < 10} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        <fieldset disabled={isSending} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Área</legend>
          <div className="flex flex-wrap gap-2">{activeAreas.map((area) => <FilterChip key={area.id} active={areaId === area.id} className="min-h-11" onClick={() => { setAreaId(area.id); setCategoryId(''); }}>{area.nombre}</FilterChip>)}</div>
          {attempted && !validArea && <p role="alert" className="text-sm text-critical">Selecciona un área.</p>}
        </fieldset>
        <fieldset disabled={isSending} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Categoría</legend>
          {validArea ? <div className="flex flex-wrap gap-2">{availableCategories.map((category) => <FilterChip key={category.id} active={categoryId === category.id} className="min-h-11" onClick={() => setCategoryId(category.id)}>{category.nombre}</FilterChip>)}</div>
            : <p className="text-sm text-text-subtle">Elige un área para ver sus categorías.</p>}
          {attempted && !validCategory && <p role="alert" className="text-sm text-critical">Selecciona una categoría del área elegida.</p>}
        </fieldset>
        <Field label="Sucursal del ticket" htmlFor={`${id}-branch`} error={attempted && !validBranch ? 'Selecciona una sucursal activa.' : undefined}>
          <Select id={`${id}-branch`} className="w-full min-h-11" value={branch} disabled={isSending} onChange={(event) => setBranch(event.target.value)}>
            {!activeBranches.length && <option value="">Sin sucursales activas</option>}
            {activeBranches.map((item) => <option key={item.code} value={item.code}>{item.code} - {item.name}</option>)}
          </Select>
        </Field>
        <Button variant="plain" className="min-h-11 text-brand-text underline underline-offset-4" disabled={isSending} onClick={onUseFullForm}>Usar el formulario completo</Button>
        <Button type="submit" variant="primary" className="w-full min-h-11" disabled={isSending || processing}>{isSending ? 'Enviando…' : 'Enviar'}</Button>
      </form>
    </ModalLayout>
  );
}
