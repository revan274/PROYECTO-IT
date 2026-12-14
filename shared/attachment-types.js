export const ATTACHMENT_MIME_TYPES = Object.freeze({
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  txt: 'text/plain',
  log: 'text/plain',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
});

export const ATTACHMENT_EXTENSIONS = Object.freeze(Object.keys(ATTACHMENT_MIME_TYPES));
export const ATTACHMENT_ACCEPT = `${ATTACHMENT_EXTENSIONS.map((extension) => `.${extension}`).join(',')},image/*`;
export const ATTACHMENT_TYPE_ERROR = 'Tipo de archivo no permitido. Usa JPG, PNG, WEBP, GIF, PDF, TXT, CSV, XLSX o DOCX.';

export function getAttachmentExtension(fileName) {
  if (typeof fileName !== 'string') return '';
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

export function isAllowedAttachmentName(fileName) {
  return Object.hasOwn(ATTACHMENT_MIME_TYPES, getAttachmentExtension(fileName));
}
