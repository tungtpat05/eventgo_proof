import mammoth from 'mammoth';
import { ValidationError } from '@/domain/errors';

const ZIP_PK_HEADER_BYTE_0 = 0x50;
const ZIP_PK_HEADER_BYTE_1 = 0x4b;

function hasPkZipHeader(buffer: Buffer): boolean {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer[0] === ZIP_PK_HEADER_BYTE_0 &&
    buffer[1] === ZIP_PK_HEADER_BYTE_1
  );
}

/**
 * Extracts readable plain text from an uploaded `.docx` OOXML archive buffer.
 * Rejects spoofed/non-PK buffers, corrupt archives, and empty documents with `ValidationError`.
 */
export async function extractTextFromDocxBuffer(buffer: Buffer): Promise<string> {
  if (!hasPkZipHeader(buffer)) {
    throw new ValidationError('Invalid .docx file: missing PKZIP header signature.');
  }

  let rawText: string;
  try {
    const result = await mammoth.extractRawText({ buffer });
    rawText = result.value ?? '';
  } catch {
    throw new ValidationError('Unable to read .docx document. The file may be corrupted or unsupported.');
  }

  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) {
    throw new ValidationError('The uploaded .docx file does not contain any readable text.');
  }

  return normalized;
}
