import { assetPrefixColor, parseAssetTagNumber, tagPrefixForTipo } from '../../shared/asset-identity.js';
import { escapeHtml } from '../utils/format';

export type LabelSheetFormat = 'carta' | 'termica';

export interface LabelSheetItem {
  tag: string;
  sitio: string;
  area: string;
  /** Ubicación exacta dentro del área (p. ej. "Caja Rápida 1"). Opcional. */
  ubicacion?: string;
  descripcion: string;
  /** SVG del QR ya renderizado (confiable: lo genera qrcode.react en el cliente). */
  qrSvg: string;
}

function prefixOf(item: LabelSheetItem): string {
  const tag = item.tag.toUpperCase();
  if (parseAssetTagNumber(tag) !== null) return tag.split('-')[0];
  return tagPrefixForTipo(item.descripcion);
}

/**
 * Hoja de etiquetas 50x25 mm. Función pura: datos → HTML.
 * carta: rejilla en hoja carta; termica: una etiqueta por página.
 */
export function buildAssetLabelSheetHtml(items: LabelSheetItem[], format: LabelSheetFormat, sitioNombre: string): string {
  const page = format === 'carta'
    ? '@page { size: letter; margin: 10mm; } .sheet { display: grid; grid-template-columns: repeat(4, 50mm); gap: 2mm; }'
    : '@page { size: 50mm 25mm; margin: 0; } .label { page-break-after: always; }';

  const labels = items.map((item) => {
    const color = assetPrefixColor(prefixOf(item));
    const ubicacion = [item.sitio, item.area].filter(Boolean).join(' · ');
    return `<div class="label">
  <div class="qr">${item.qrSvg}</div>
  <div class="info">
    <p class="tag">${escapeHtml(item.tag)}</p>
    <p class="loc">${escapeHtml(ubicacion)}</p>
${item.ubicacion?.trim() ? `    <p class="place">${escapeHtml(item.ubicacion.trim())}</p>
` : ''}    <p class="desc">${escapeHtml(item.descripcion)}</p>
  </div>
  <div class="stripe" style="background:${color}"></div>
</div>`;
  }).join('\n');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Etiquetas ${escapeHtml(sitioNombre)}</title>
  <style>
    ${page}
    * { box-sizing: border-box; margin: 0; font-family: Arial, sans-serif; }
    .label { position: relative; width: 50mm; height: 25mm; display: flex; align-items: center; gap: 1.5mm; padding: 1.5mm 3.5mm 1.5mm 1.5mm; border: 0.2mm dashed #cbd5e1; overflow: hidden; }
    .qr { width: 21mm; height: 21mm; flex: none; }
    .qr svg { width: 100%; height: 100%; }
    .info { min-width: 0; }
    .tag { font-size: 11pt; font-weight: 700; letter-spacing: 0.3pt; }
    .loc { font-size: 7pt; font-weight: 600; }
    .place { font-size: 6.5pt; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .desc { font-size: 6pt; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .stripe { position: absolute; right: 0; top: 0; bottom: 0; width: 2.5mm; }
  </style>
</head>
<body>
  <div class="sheet">
${labels}
  </div>
</body>
</html>`;
}
