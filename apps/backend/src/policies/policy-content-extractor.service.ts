import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'node:fs';
import { promises as fsPromises } from 'node:fs';
import { extname, isAbsolute, join } from 'node:path';
import { PDFParse } from 'pdf-parse';

@Injectable()
export class PolicyContentExtractorService {
  private readonly logger = new Logger(PolicyContentExtractorService.name);

  async extractFromUploadedFile(
    file: Pick<Express.Multer.File, 'path' | 'mimetype' | 'buffer' | 'originalname'>,
  ): Promise<string | null> {
    if (file.buffer && file.buffer.length > 0) {
      return this.extractFromBuffer(
        file.buffer,
        file.mimetype,
        file.originalname,
      );
    }

    if (file.path) {
      return this.extractFromAbsoluteFilePath(file.path, file.mimetype);
    }

    return null;
  }

  async extractFromBuffer(
    buffer: Buffer,
    fileType: string,
    fileNameHint = 'document.pdf',
  ): Promise<string | null> {
    const result = await this.extractDocumentFromBuffer(buffer, fileType, fileNameHint);
    return result.text;
  }

  async extractDocumentFromUploadedFile(
    file: Pick<Express.Multer.File, 'path' | 'mimetype' | 'buffer' | 'originalname'>,
  ): Promise<{ text: string | null; pageCount: number | null }> {
    if (file.buffer && file.buffer.length > 0) {
      return this.extractDocumentFromBuffer(
        file.buffer,
        file.mimetype,
        file.originalname,
      );
    }

    if (file.path) {
      const text = await this.extractFromAbsoluteFilePath(file.path, file.mimetype);
      return { text, pageCount: null };
    }

    return { text: null, pageCount: null };
  }

  async extractDocumentFromBuffer(
    buffer: Buffer,
    fileType: string,
    fileNameHint = 'document.pdf',
  ): Promise<{ text: string | null; pageCount: number | null }> {
    try {
      const extension = extname(fileNameHint).toLowerCase();
      const normalizedFileType = fileType.toLowerCase();

      if (normalizedFileType.includes('pdf') || extension === '.pdf') {
        const parser = new PDFParse({ data: buffer });

        try {
          const parsed = await parser.getText();
          const text = this.normalizeExtractedText(parsed.text);
          const pageCount = this.readPageCount(parsed, parsed.text);
          return { text, pageCount };
        } finally {
          await parser.destroy();
        }
      }

      if (
        normalizedFileType.startsWith('text/') ||
        extension === '.txt' ||
        extension === '.md'
      ) {
        return {
          text: this.normalizeExtractedText(buffer.toString('utf8')),
          pageCount: null,
        };
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unknown extraction error.';

      this.logger.warn(
        `Unable to extract policy content from buffer (${fileNameHint}): ${message}`,
      );
    }

    return { text: null, pageCount: null };
  }

  async extractFromStoredFile(
    filePath: string,
    fileType: string,
  ): Promise<string | null> {
    const absoluteFilePath = this.resolveStoredFilePath(filePath);

    if (!absoluteFilePath) {
      return null;
    }

    return this.extractFromAbsoluteFilePath(absoluteFilePath, fileType);
  }

  private async extractFromAbsoluteFilePath(
    absoluteFilePath: string,
    fileType: string,
  ): Promise<string | null> {
    if (!fs.existsSync(absoluteFilePath)) {
      return null;
    }

    try {
      const buffer = await fsPromises.readFile(absoluteFilePath);
      return this.extractFromBuffer(buffer, fileType, absoluteFilePath);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unknown extraction error.';

      this.logger.warn(
        `Unable to extract policy content from ${absoluteFilePath}: ${message}`,
      );
      return null;
    }
  }

  private resolveStoredFilePath(filePath: string) {
    const trimmedPath = filePath.trim();

    if (!trimmedPath || trimmedPath.startsWith('storage:')) {
      return null;
    }

    const normalizedPath = trimmedPath.replace(/^\/+/, '');
    const candidates = [
      isAbsolute(trimmedPath) ? trimmedPath : join(process.cwd(), normalizedPath),
      join(process.cwd(), 'apps', 'backend', normalizedPath),
    ];

    return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
  }

  private normalizeExtractedText(text: string | null | undefined) {
    if (!text) {
      return null;
    }

    const normalizedText = text
      .replace(/\r\n/g, '\n')
      .replace(/\u0000/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return normalizedText.length > 0 ? normalizedText : null;
  }

  private readPageCount(parsed: unknown, text: string | null | undefined) {
    if (parsed && typeof parsed === 'object') {
      const record = parsed as { total?: unknown; pages?: unknown; numpages?: unknown };
      for (const value of [record.total, record.pages, record.numpages]) {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          return Math.round(value);
        }
      }
    }

    if (!text) {
      return null;
    }

    const breaks = text.split('\f').filter((part) => part.trim().length > 0);
    return breaks.length > 1 ? breaks.length : null;
  }
}
