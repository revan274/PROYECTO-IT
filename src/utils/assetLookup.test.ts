import { describe, expect, test } from 'vitest';
import type { Activo } from '../types/app';
import { decodeAssetQrTokenId, resolveAssetScan } from './assetLookup';

// Así un Urovo (modo teclado) o la cámara encuentran el mismo activo por cualquiera
// de sus tres identificadores. Si el orden se rompe, un serie que coincide con un tag
// ajeno abriría el equipo equivocado.

function asset(partial: Partial<Activo>): Activo {
  return {
    id: 1, tag: 'CPU-00001', tipo: 'CPU', marca: 'Dell', ubicacion: 'Caja 1',
    estado: 'Operativo', serial: 'SN-1', fechaCompra: '2026-01-01', ...partial,
  };
}

function tokenFor(aid: number): string {
  const payload = btoa(JSON.stringify({ v: 1, t: 'activo', aid, iat: 1 }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `mtiqr1.${payload}.firmaFalsa_123`;
}

const activos = [
  asset({ id: 10, tag: 'CPU-00042', serial: '5CG1234XYZ' }),
  asset({ id: 11, tag: 'MON-00043', serial: 'CN0ABC' }),
];

describe('decodeAssetQrTokenId', () => {
  test('lee el aid del payload y rechaza basura', () => {
    expect(decodeAssetQrTokenId(tokenFor(10))).toBe(10);
    expect(decodeAssetQrTokenId('mtiqr1.@@@.x')).toBeNull();
    expect(decodeAssetQrTokenId('')).toBeNull();
  });
});

describe('resolveAssetScan', () => {
  test('un QR firmado (también dentro de una URL) resuelve por id', () => {
    const result = resolveAssetScan(`https://mesa.example/qr?token=${tokenFor(11)}`, activos);
    expect(result).toMatchObject({ kind: 'token', assetId: 11 });
    expect(result.kind === 'token' && result.asset?.tag).toBe('MON-00043');
  });

  test('un QR de un activo que no está en la lista local conserva el id', () => {
    expect(resolveAssetScan(tokenFor(99), activos)).toMatchObject({ kind: 'token', assetId: 99, asset: null });
  });

  test('el tag gana a la serie y no distingue mayúsculas ni espacios', () => {
    expect(resolveAssetScan('  cpu-00042\n', activos)).toMatchObject({ kind: 'tag', asset: { id: 10 } });
  });

  test('si no es tag, busca por número de serie', () => {
    expect(resolveAssetScan('cn0abc', activos)).toMatchObject({ kind: 'serial', asset: { id: 11 } });
  });

  test('lo demás es desconocido y conserva el código limpio', () => {
    expect(resolveAssetScan(' 7501234567890 ', activos)).toEqual({ kind: 'unknown', code: '7501234567890' });
  });
});
