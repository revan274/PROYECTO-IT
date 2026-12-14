export const PHOTO_PROCESSING_ERROR = 'No se pudo procesar esta foto. Intenta con otra o toma una captura de pantalla.';
const MAX_SIDE = 1600;
const MAX_BYTES = 4 * 1024 * 1024;

async function decodePhoto(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Algunos navegadores decodifican más formatos con <img> que con ImageBitmap.
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error(PHOTO_PROCESSING_ERROR)); };
    image.src = url;
  });
}

/** Transforma una imagen en un JPEG independiente, sin estado React ni mutar el original. */
export async function compressImage(file: Blob): Promise<Blob> {
  let decoded: Awaited<ReturnType<typeof decodePhoto>> | undefined;
  try {
    decoded = await decodePhoto(file);
    if (!Number.isFinite(decoded.width) || !Number.isFinite(decoded.height) || decoded.width <= 0 || decoded.height <= 0) throw new Error();
    const scale = Math.min(1, MAX_SIDE / Math.max(decoded.width, decoded.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(decoded.width * scale));
    canvas.height = Math.max(1, Math.round(decoded.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
    // Reexportar los píxeles con canvas elimina intencionalmente los metadatos EXIF,
    // incluida la ubicación GPS. Nunca se suben los bytes del archivo original.
    for (const quality of [0.8, 0.7, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob?.type === 'image/jpeg' && blob.size > 0 && blob.size <= MAX_BYTES) return blob;
    }
    throw new Error();
  } catch {
    throw new Error(PHOTO_PROCESSING_ERROR);
  } finally {
    decoded?.release();
  }
}
