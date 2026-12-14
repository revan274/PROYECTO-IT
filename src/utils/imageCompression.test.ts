import { afterEach, expect, test, vi } from 'vitest';
import { compressImage, PHOTO_PROCESSING_ERROR } from './imageCompression';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function canvasMock(results: Array<Blob | null> = [new Blob(['jpeg'], { type: 'image/jpeg' })]) {
  const drawImage = vi.fn();
  let index = 0;
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(results[Math.min(index++, results.length - 1)]));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  return { drawImage, toBlob };
}

test.each([[4000, 2000, 1600, 800], [1000, 3000, 533, 1600], [800, 600, 800, 600]])('redimensiona %s × %s sin ampliar y conserva proporción', async (width, height, targetWidth, targetHeight) => {
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap));
  const { drawImage, toBlob } = canvasMock();
  const result = await compressImage(new Blob(['original con metadatos']));
  expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, targetWidth, targetHeight);
  expect((toBlob.mock.instances[0] as HTMLCanvasElement).width).toBe(targetWidth);
  expect((toBlob.mock.instances[0] as HTMLCanvasElement).height).toBe(targetHeight);
  expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.8);
  expect(result.type).toBe('image/jpeg');
  expect(bitmap.close).toHaveBeenCalledOnce();
});

test('baja calidad a 0.7 y 0.6 hasta que la foto cabe en 4 MB', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1600, height: 1200, close: vi.fn() })));
  const large = new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: 'image/jpeg' });
  const small = new Blob(['jpeg'], { type: 'image/jpeg' });
  const { toBlob } = canvasMock([large, large, small]);
  expect(await compressImage(new Blob())).toBe(small);
  expect(toBlob.mock.calls.map((call) => call[2])).toEqual([0.8, 0.7, 0.6]);
});

test('rechaza la imagen que sigue superando 4 MB y libera el bitmap', async () => {
  const close = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1600, height: 1200, close })));
  canvasMock([new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: 'image/jpeg' })]);
  await expect(compressImage(new Blob())).rejects.toThrow(PHOTO_PROCESSING_ERROR);
  expect(close).toHaveBeenCalledOnce();
});

function fallbackImage(fail: boolean) {
  const revoke = vi.fn();
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:decode-photo');
    static revokeObjectURL = revoke;
  });
  vi.stubGlobal('Image', class {
    naturalWidth = 800;
    naturalHeight = 600;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) { queueMicrotask(() => { if (fail) this.onerror?.(); else this.onload?.(); }); }
  });
  return revoke;
}

test('usa img como respaldo y libera su URL temporal', async () => {
  vi.stubGlobal('createImageBitmap', undefined);
  const revoke = fallbackImage(false);
  canvasMock();
  expect((await compressImage(new Blob())).type).toBe('image/jpeg');
  expect(revoke).toHaveBeenCalledWith('blob:decode-photo');
});

test('muestra un error claro cuando el navegador no decodifica la imagen', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('HEIC no disponible'); }));
  const revoke = fallbackImage(true);
  await expect(compressImage(new Blob(['heic'], { type: 'image/heic' }))).rejects.toThrow(PHOTO_PROCESSING_ERROR);
  expect(revoke).toHaveBeenCalledWith('blob:decode-photo');
});

test('rechaza una exportación nula y libera los recursos', async () => {
  const close = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 600, close })));
  canvasMock([null]);
  await expect(compressImage(new Blob())).rejects.toThrow(PHOTO_PROCESSING_ERROR);
  expect(close).toHaveBeenCalledOnce();
});
