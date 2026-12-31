import fs from 'node:fs/promises';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import type { AppDatabase } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { MAX_FILE_SIZE_BYTES } from '../security/fileValidator.js';
import { sanitizeDownloadFilename } from '../security/pathGuard.js';
import {
  buildFilePreview,
  deleteOwnedFile,
  FileNotFoundError,
  FileValidationError,
  getOwnedFileWithPath,
  listUserFiles,
  saveUploadedFile,
} from '../services/fileService.js';

export interface FilesRouterOptions {
  uploadsDir: string;
  maxFileSizeBytes?: number;
}

function handleFileError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof FileValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof FileNotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  next(err);
}

function buildContentDisposition(disposition: 'inline' | 'attachment', originalName: string): string {
  const safeName = sanitizeDownloadFilename(originalName);
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, '_');
  const utf8Encoded = encodeURIComponent(safeName);
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

export function createFilesRouter(db: AppDatabase, options: FilesRouterOptions): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: options.maxFileSizeBytes ?? MAX_FILE_SIZE_BYTES },
  });

  router.use(requireAuth);

  router.get('/', (req, res, next) => {
    try {
      const rawCategory = typeof req.query.category === 'string' ? req.query.category : undefined;
      const files = listUserFiles(db, req.user!.id, rawCategory);
      res.status(200).json({ files });
    } catch (err) {
      handleFileError(err, res, next);
    }
  });

  router.post('/', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Brak pliku w żądaniu' });
        return;
      }

      const saved = await saveUploadedFile(db, options.uploadsDir, req.user!.id, req.file);
      res.status(201).json({ file: saved });
    } catch (err) {
      handleFileError(err, res, next);
    }
  });

  router.get('/:id/preview', async (req, res, next) => {
    try {
      const fileId = String(req.params.id ?? '');
      const preview = await buildFilePreview(db, options.uploadsDir, fileId, req.user!.id);

      if (preview.kind === 'binary') {
        res.setHeader('Content-Type', preview.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Disposition', buildContentDisposition('inline', preview.originalName));
        res.status(200).send(preview.buffer);
        return;
      }

      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).json(preview);
    } catch (err) {
      handleFileError(err, res, next);
    }
  });

  router.get('/:id/download', async (req, res, next) => {
    try {
      const fileId = String(req.params.id ?? '');
      const { record, filePath } = getOwnedFileWithPath(db, options.uploadsDir, fileId, req.user!.id);
      const data = await fs.readFile(filePath);

      res.setHeader('Content-Type', record.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', buildContentDisposition('attachment', record.originalName));
      res.status(200).send(data);
    } catch (err) {
      handleFileError(err, res, next);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const fileId = String(req.params.id ?? '');
      await deleteOwnedFile(db, options.uploadsDir, fileId, req.user!.id);
      res.status(200).json({ ok: true });
    } catch (err) {
      handleFileError(err, res, next);
    }
  });

  return router;
}
