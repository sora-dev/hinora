import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx']);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
]);

function fileExtension(originalname: string) {
  const parts = originalname.toLowerCase().split('.');
  return parts.length > 1 ? parts.at(-1) ?? '' : '';
}

export function policyUploadFileFilter(
  _request: Request,
  file: Express.Multer.File,
  callback: (error: Error | null, acceptFile: boolean) => void,
) {
  const extension = fileExtension(file.originalname);
  if (!ALLOWED_EXTENSIONS.has(extension) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    callback(
      new BadRequestException('Only PDF, DOC, and DOCX policy files are allowed.'),
      false,
    );
    return;
  }
  callback(null, true);
}

export function assertPolicyFileContents(file: Express.Multer.File) {
  const extension = fileExtension(file.originalname);
  const bytes = file.buffer?.subarray(0, 8) ?? Buffer.alloc(0);
  if (extension === 'pdf') {
    if (!bytes.toString('utf8').startsWith('%PDF')) {
      throw new BadRequestException('That file is not a valid PDF.');
    }
    return 'application/pdf';
  }
  if (extension === 'docx') {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      throw new BadRequestException('That file is not a valid Word document.');
    }
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (bytes[0] !== 0xd0 || bytes[1] !== 0xcf || bytes[2] !== 0x11 || bytes[3] !== 0xe0) {
    throw new BadRequestException('That file is not a valid Word document.');
  }
  return 'application/msword';
}

export function policyFileResponseHeaders(fileName: string, contentType: string) {
  const safeType =
    contentType === 'application/pdf'
      ? 'application/pdf'
      : ALLOWED_MIME_TYPES.has(contentType)
        ? contentType
        : 'application/octet-stream';
  const disposition =
    safeType === 'application/pdf' ? 'inline' : 'attachment';
  return {
    contentType: safeType,
    contentDisposition: `${disposition}; filename="${fileName.replace(/"/g, '')}"`,
  };
}
