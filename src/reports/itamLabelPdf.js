// Generador puro de servidor: datos planos -> PDF vectorial. Nunca importa React ni el store.
import bwip from 'bwip-js';
import { PDFDocument } from 'pdfkit';
import { validLabelCode } from '../../shared/itam-labels.js';

const mm = (value) => value * 72 / 25.4;
const MODULE = 2 * 72 / 203; // Dos puntos físicos por módulo en la TE210 de 203 DPI.
export const LABEL_PAGE_SIZE = [mm(60), mm(40)];

export function labelBarcode(code) {
  if (!validLabelCode(code)) throw new Error('Usa un código en mayúsculas, números y guiones, de hasta 32 caracteres.');
  const [{ sbs }] = bwip.raw({ bcid: 'code128', text: code, includetext: false });
  const width = (sbs.reduce((sum, item) => sum + item, 0) + 20) * MODULE;
  if (width > mm(56)) {
    throw new Error('El código es demasiado ancho para 60 mm. Acórtalo para conservar barras legibles.');
  }
  return { widths: sbs, width, module: MODULE, quietZone: 10 * MODULE };
}

function centered(doc, text, y, size, bold = false, color = 'black') {
  const width = mm(54);
  let value = String(text || '').replace(/[\r\n\t]/g, ' ');
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
  while (size > 6.5 && doc.fontSize(size).widthOfString(value) > width) size -= 0.25;
  while (value.length > 1 && doc.fontSize(size).widthOfString(value) > width) value = value.slice(0, -2) + '…';
  doc.fillColor(color).fontSize(size).text(value, mm(3), mm(y), { width, align: 'center', lineBreak: false });
}

/** Un equipo por página de 60 x 40 mm, repetido copies veces; sin escalado de barras. */
export async function buildItamLabelPdf(items, copies = 1) {
  if (!Array.isArray(items) || !items.length || !Number.isInteger(copies) || copies < 1 || copies > 10 || items.length * copies > 100) {
    throw new Error('Selecciona entre 1 y 100 etiquetas, con hasta 10 copias por activo.');
  }
  const barcodes = items.map((item) => labelBarcode(item.code));
  const doc = new PDFDocument({ autoFirstPage: false, compress: true, info: { Title: 'Los Gigantes | Control de activos', Author: 'Mesa TI' } });
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  try {
    for (const [index, item] of items.entries()) {
      for (let copy = 0; copy < copies; copy++) {
        doc.addPage({ size: LABEL_PAGE_SIZE, margin: 0 });
        doc.roundedRect(mm(2), mm(2), mm(56), mm(7.7), mm(1.2)).fill('black');
        centered(doc, 'LOS GIGANTES  |  MESA TI', 2.7, 9, true, 'white');
        centered(doc, 'CONTROL DE ACTIVOS', 6.4, 6.8, true, 'white');
        centered(doc, item.equipment, 10.7, 10, true);
        centered(doc, [item.site, item.branchName].filter(Boolean).join(' / '), 15, 7.8);
        const barcode = barcodes[index];
        let x = (LABEL_PAGE_SIZE[0] - barcode.width) / 2 + barcode.quietZone;
        doc.fillColor('black');
        for (const [position, width] of barcode.widths.entries()) {
          if (position % 2 === 0) doc.rect(x, mm(19), width * barcode.module, mm(11.2)).fill();
          x += width * barcode.module;
        }
        centered(doc, item.code, 31.2, 11.5, true);
        if (item.previousReference) centered(doc, 'Ref. anterior: ' + item.previousReference, 36.2, 7);
      }
    }
    doc.end();
  } catch (error) {
    doc.destroy(error);
  }
  return result;
}
