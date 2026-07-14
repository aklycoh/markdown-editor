const fs = require('fs');
const path = require('path');

function defaultDocumentFormat(platform = process.platform) {
  return {
    encoding: 'utf8',
    bom: platform === 'win32',
    eol: platform === 'win32' ? 'crlf' : 'lf'
  };
}

function detectEol(text) {
  const crlfCount = (text.match(/\r\n/g) || []).length;
  const lfCount = (text.match(/(^|[^\r])\n/g) || []).length;
  return crlfCount > lfCount ? 'crlf' : 'lf';
}

function decodeDocument(buffer) {
  let encoding = 'utf8';
  let bom = false;
  let content;

  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    bom = true;
    content = buffer.subarray(3).toString('utf8');
  } else if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    encoding = 'utf16le';
    bom = true;
    content = buffer.subarray(2).toString('utf16le');
  } else if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    encoding = 'utf16be';
    bom = true;
    const body = Buffer.from(buffer.subarray(2));
    if (body.length % 2 === 0) {
      body.swap16();
    }
    content = body.toString('utf16le');
  } else {
    content = buffer.toString('utf8');
  }

  const eol = detectEol(content);
  return {
    content: content.replace(/\r\n?/g, '\n'),
    format: { encoding, bom, eol }
  };
}

function normalizeFormat(format, platform = process.platform) {
  const defaults = defaultDocumentFormat(platform);
  const encoding = ['utf8', 'utf16le', 'utf16be'].includes(format?.encoding)
    ? format.encoding
    : defaults.encoding;

  return {
    encoding,
    bom: typeof format?.bom === 'boolean' ? format.bom : defaults.bom,
    eol: format?.eol === 'crlf' ? 'crlf' : 'lf'
  };
}

function encodeDocument(content, format, platform = process.platform) {
  const normalizedFormat = normalizeFormat(format, platform);
  const normalizedContent = String(content).replace(/\r\n?/g, '\n');
  const text = normalizedFormat.eol === 'crlf'
    ? normalizedContent.replace(/\n/g, '\r\n')
    : normalizedContent;

  if (normalizedFormat.encoding === 'utf16le') {
    const body = Buffer.from(text, 'utf16le');
    return normalizedFormat.bom ? Buffer.concat([Buffer.from([0xff, 0xfe]), body]) : body;
  }

  if (normalizedFormat.encoding === 'utf16be') {
    const body = Buffer.from(text, 'utf16le');
    if (body.length % 2 === 0) {
      body.swap16();
    }
    return normalizedFormat.bom ? Buffer.concat([Buffer.from([0xfe, 0xff]), body]) : body;
  }

  const body = Buffer.from(text, 'utf8');
  return normalizedFormat.bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body;
}

async function atomicWriteFile(filePath, data) {
  const directory = path.dirname(filePath);
  const temporaryPath = path.join(
    directory,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`
  );

  await fs.promises.mkdir(directory, { recursive: true });
  try {
    await fs.promises.writeFile(temporaryPath, data);
    await fs.promises.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.promises.rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }
}

module.exports = {
  atomicWriteFile,
  decodeDocument,
  defaultDocumentFormat,
  detectEol,
  encodeDocument,
  normalizeFormat
};
