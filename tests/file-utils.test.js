const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  atomicWriteFile,
  decodeDocument,
  defaultDocumentFormat,
  encodeDocument
} = require('../electron/file-utils');

test('Windows defaults use UTF-8 BOM and CRLF', () => {
  assert.deepEqual(defaultDocumentFormat('win32'), {
    encoding: 'utf8',
    bom: true,
    eol: 'crlf'
  });
});

test('UTF-8 BOM and CRLF are detected and normalized for editing', () => {
  const buffer = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from('# 标题\r\n正文\r\n', 'utf8')
  ]);
  const result = decodeDocument(buffer);

  assert.equal(result.content, '# 标题\n正文\n');
  assert.deepEqual(result.format, {
    encoding: 'utf8',
    bom: true,
    eol: 'crlf'
  });
});

test('UTF-16 LE documents round-trip without changing format', () => {
  const format = { encoding: 'utf16le', bom: true, eol: 'crlf' };
  const encoded = encodeDocument('第一行\n第二行', format);
  const decoded = decodeDocument(encoded);

  assert.equal(decoded.content, '第一行\n第二行');
  assert.deepEqual(decoded.format, format);
});

test('atomicWriteFile replaces an existing file', async (t) => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'markdown-editor-test-'));
  t.after(() => fs.promises.rm(directory, { recursive: true, force: true }));
  const filePath = path.join(directory, 'document.md');

  await fs.promises.writeFile(filePath, 'old');
  await atomicWriteFile(filePath, Buffer.from('new'));

  assert.equal(await fs.promises.readFile(filePath, 'utf8'), 'new');
  assert.deepEqual(await fs.promises.readdir(directory), ['document.md']);
});
