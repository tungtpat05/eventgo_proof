import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ValidationError } from '../src/domain/errors';
import { MAX_AI_BRIEF_FILE_BYTES } from '../src/application/validation/ai-brief-schema';
import { extractTextFromDocxBuffer } from '../src/infrastructure/ai/docx-text-extractor';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Minimal uncompressed PKZIP builder for test fixtures (e.g. empty .docx archive).
 */
function buildStoredZipBuffer(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8); // Store (no compression)
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory file header
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildEmptyDocxBuffer(): Buffer {
  return buildStoredZipBuffer([
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'word/document.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:body><w:p><w:r><w:t>   </w:t></w:r></w:p></w:body>' +
        '</w:document>',
    },
  ]);
}

describe('extractTextFromDocxBuffer', () => {
  test('throws ValidationError on non-PK spoofed bytes and empty buffers', async () => {
    await assert.rejects(
      () => extractTextFromDocxBuffer(Buffer.from('not-a-docx')),
      (err: unknown) => err instanceof ValidationError
    );

    await assert.rejects(
      () => extractTextFromDocxBuffer(Buffer.from('%PDF-1.7 fake pdf')),
      (err: unknown) => err instanceof ValidationError
    );

    await assert.rejects(
      () => extractTextFromDocxBuffer(Buffer.alloc(0)),
      (err: unknown) => err instanceof ValidationError
    );
  });

  test('throws ValidationError on oversized buffer (> MAX_AI_BRIEF_FILE_BYTES) before mammoth parsing', async () => {
    const oversized = Buffer.alloc(MAX_AI_BRIEF_FILE_BYTES + 1);
    oversized[0] = 0x50;
    oversized[1] = 0x4b;
    oversized[2] = 0x03;
    oversized[3] = 0x04;

    await assert.rejects(
      () => extractTextFromDocxBuffer(oversized),
      (err: unknown) => err instanceof ValidationError && /exceeds maximum allowed size/i.test(err.message)
    );
  });

  test('throws ValidationError on corrupt PK archive and blank .docx document', async () => {
    await assert.rejects(
      () => extractTextFromDocxBuffer(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00, 0x11])),
      (err: unknown) => err instanceof ValidationError
    );

    await assert.rejects(
      () => extractTextFromDocxBuffer(buildEmptyDocxBuffer()),
      (err: unknown) => err instanceof ValidationError
    );
  });

  test('extracts readable Vietnamese text from public/templates/EventGo_Event_Brief_Template_VI.docx', async () => {
    const filePath = path.resolve(process.cwd(), 'public/templates/EventGo_Event_Brief_Template_VI.docx');
    const buffer = fs.readFileSync(filePath);
    const text = await extractTextFromDocxBuffer(buffer);

    assert.ok(text.length > 200, 'Expected substantial extracted Vietnamese brief text');
    assert.ok(text.includes('THÔNG TIN'), 'Expected Vietnamese campaign overview heading');
    assert.ok(text.includes('ĐỊA ĐIỂM') || text.includes('GIAN HÀNG'), 'Expected location/booth section');
    assert.ok(text.includes('CHECKLIST') || text.includes('TIÊU CHÍ'), 'Expected checklist section');
  });

  test('extracts readable English text from public/templates/EventGo_Event_Brief_Template_EN.docx', async () => {
    const filePath = path.resolve(process.cwd(), 'public/templates/EventGo_Event_Brief_Template_EN.docx');
    const buffer = fs.readFileSync(filePath);
    const text = await extractTextFromDocxBuffer(buffer);

    assert.ok(text.length > 200, 'Expected substantial extracted English brief text');
    assert.ok(text.toUpperCase().includes('CAMPAIGN'), 'Expected English campaign overview heading');
    assert.ok(text.toUpperCase().includes('LOCATION') || text.toUpperCase().includes('BOOTH'), 'Expected location/booth section');
    assert.ok(text.toUpperCase().includes('CHECKLIST'), 'Expected checklist section');
  });
});
