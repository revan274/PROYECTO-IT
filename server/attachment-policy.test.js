import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeStrictBase64, validateAttachment } from './modules/attachment-policy.js';
import { ATTACHMENT_MIME_TYPES, ATTACHMENT_TYPE_ERROR } from '../shared/attachment-types.js';
import { sanitizeUploadFileName } from './utils/helpers.js';

const signatures = {
  jpg: Buffer.from('ffd8ffe000104a464946', 'hex'),
  jpeg: Buffer.from('ffd8ffe100', 'hex'),
  png: Buffer.from('89504e470d0a1a0a', 'hex'),
  gif: Buffer.from('GIF89a'),
  webp: Buffer.from('524946460400000057454250', 'hex'),
  pdf: Buffer.from('%PDF-1.7\n'),
  txt: Buffer.from('Evidencia de conexión: válida\n'),
  log: Buffer.from('2026-12-14 INFO Ticket abierto\n'),
  csv: Buffer.from('ticket,estado\n1,Abierto\n'),
  xlsx: Buffer.from('504b030414000000', 'hex'),
  docx: Buffer.from('504b030414000000', 'hex'),
};

for (const [extension, buffer] of Object.entries(signatures)) {
  test(`permite ${extension} con su firma y MIME canónico`, () => {
    assert.deepEqual(validateAttachment({ fileName: `reporte.${extension.toUpperCase()}`, buffer }), {
      ok: true, mimeType: ATTACHMENT_MIME_TYPES[extension], extension,
    });
  });
}

test('acepta también la firma GIF87a', () => {
  assert.equal(validateAttachment({ fileName: 'imagen.gif', buffer: Buffer.from('GIF87a') }).ok, true);
});

test('rechaza extensiones peligrosas, dobles extensiones y firmas incorrectas o incompletas', () => {
  for (const fileName of ['app.exe', 'pagina.html', 'imagen.svg', 'script.js', 'foto.jpg.exe', 'sin-extension', 'foto.']) {
    assert.deepEqual(validateAttachment({ fileName, buffer: signatures.png }), { ok: false, error: ATTACHMENT_TYPE_ERROR });
  }
  assert.equal(validateAttachment({ fileName: 'renombrado.pdf', buffer: signatures.png }).ok, false);
  for (const extension of ['jpg', 'png', 'gif', 'webp', 'pdf', 'xlsx', 'docx']) {
    assert.equal(validateAttachment({ fileName: `falso.${extension}`, buffer: Buffer.from('Sin firma') }).ok, false);
    assert.equal(validateAttachment({ fileName: `corto.${extension}`, buffer: signatures[extension].subarray(0, 2) }).ok, false);
  }
});

test('texto rechaza nulos en los primeros 4 KB y UTF-8 inválido incluso después del prefijo', () => {
  for (const extension of ['txt', 'log', 'csv']) {
    for (const buffer of [Buffer.from([65, 0, 66]), Buffer.from([0xc3, 0x28]), Buffer.concat([Buffer.alloc(4096, 65), Buffer.from([0xff])])]) {
      assert.equal(validateAttachment({ fileName: `texto.${extension}`, buffer }).ok, false);
    }
    const boundary = Buffer.concat([Buffer.alloc(4095, 65), Buffer.from('á')]);
    assert.equal(validateAttachment({ fileName: `texto.${extension}`, buffer: boundary }).ok, true);
  }
});

test('base64 estricto acepta datos canónicos y rechaza caracteres, espacios, longitudes y rellenos inválidos', () => {
  for (const text of ['Zg==', 'Zm8=', 'Zm9v', '+/8=']) {
    assert.deepEqual(decodeStrictBase64(text), Buffer.from(text, 'base64'));
  }
  for (const text of ['', null, 1234, 'Zg', 'Zg=', 'Zg===', 'Zg==!', 'Zg==\n', ' Zg==', 'Zm 9v', 'Zm-9', 'Z=g=', '=Zg=', 'Zh==', 'Zm9=']) {
    assert.equal(decodeStrictBase64(text), null, String(text));
  }
});

test('base64 estricto admite adjuntos grandes sin desbordar la evaluación de la expresión regular', () => {
  const buffer = Buffer.alloc(2 * 1024 * 1024, 65);
  assert.deepEqual(decodeStrictBase64(buffer.toString('base64')), buffer);
});

test('el saneamiento recorta el nombre conservando la última extensión y la política valida ese resultado', () => {
  assert.equal(sanitizeUploadFileName(`${'a'.repeat(200)}.png`), `${'a'.repeat(146)}.png`);
  assert.equal(sanitizeUploadFileName(`${'a'.repeat(200)}.PNG`), `${'a'.repeat(146)}.PNG`);
  assert.equal(sanitizeUploadFileName('a'.repeat(200)), 'a'.repeat(150));
  assert.equal(sanitizeUploadFileName(`${'a'.repeat(146)}.png`), `${'a'.repeat(146)}.png`);
  assert.equal(sanitizeUploadFileName(' reporte<1>.png '), 'reporte_1_.png');
  assert.equal(sanitizeUploadFileName(''), 'archivo');
  for (const name of ['foto.jpg.exe', `${'a'.repeat(200)}.jpg.exe`, `${'a'.repeat(146)}.png.${'x'.repeat(200)}`]) {
    const fileName = sanitizeUploadFileName(name);
    assert.ok(fileName.length <= 150);
    assert.equal(validateAttachment({ fileName, buffer: signatures.png }).ok, false);
  }
});
