import { TextDecoder } from 'node:util';
import { ATTACHMENT_MIME_TYPES, ATTACHMENT_TYPE_ERROR, getAttachmentExtension, isAllowedAttachmentName } from '../../shared/attachment-types.js';

/** Reject malformed padding, whitespace and noncanonical padding bits. */
export function decodeStrictBase64(text) {
  if (typeof text !== 'string' || !text.length || text.length % 4 !== 0
    || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  const buffer = Buffer.from(text, 'base64');
  return buffer.toString('base64') === text ? buffer : null;
}

function hasSignature(buffer, extension) {
  const startsWith = (signature) => buffer.subarray(0, signature.length).equals(signature);
  switch (extension) {
    case 'jpg':
    case 'jpeg': return startsWith(Buffer.from([0xff, 0xd8, 0xff]));
    case 'png': return startsWith(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'gif': return startsWith(Buffer.from('GIF87a')) || startsWith(Buffer.from('GIF89a'));
    case 'webp': return startsWith(Buffer.from('RIFF')) && buffer.subarray(8, 12).equals(Buffer.from('WEBP'));
    case 'pdf': return startsWith(Buffer.from('%PDF-'));
    case 'xlsx':
    case 'docx': return startsWith(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    case 'txt':
    case 'log':
    case 'csv':
      if (buffer.subarray(0, 4096).includes(0)) return false;
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(buffer);
        return true;
      } catch {
        return false;
      }
    default: return false;
  }
}

/** MIME is derived exclusively from the allowed extension and matching bytes. */
export function validateAttachment({ fileName, buffer }) {
  const extension = getAttachmentExtension(fileName);
  if (!isAllowedAttachmentName(fileName) || !Buffer.isBuffer(buffer) || !buffer.length || !hasSignature(buffer, extension)) {
    return { ok: false, error: ATTACHMENT_TYPE_ERROR };
  }
  return { ok: true, mimeType: ATTACHMENT_MIME_TYPES[extension], extension };
}
