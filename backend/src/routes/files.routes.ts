import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { Router } from 'express';
import multer from 'multer';
import type { AppDatabase, FileRecord } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { MAX_FILE_SIZE_BYTES, validateFileBuffer } from '../security/fileValidator.js';
import { resolveSafeFilePath, sanitizeDownloadFilename } from '../security/pathGuard.js';

export interface PublicFile {
  id: string;
  originalName: string;
  mimeType: string;
  category: FileRecord['category'];
  size: number;
  createdAt: string;
}

export function toPublicFile(file: FileRecord): PublicFile {
  return {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    category: file.category,
    size: file.size,
    createdAt: file.createdAt,
  };
}

export interface FilesRouterOptions {
  uploadsDir: string;
  maxFileSizeBytes?: number;
}

export function createFilesRouter(db: AppDatabase, options: FilesRouterOptions): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: options.maxFileSizeBytes ?? MAX_FILE_SIZE_BYTES },
  });

  router.use(requireAuth);

  router.post('/', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Brak pliku w żądaniu' });
        return;
      }

      const validation = await validateFileBuffer(req.file.buffer, req.file.originalname);
      if (!validation.valid || !validation.mimeType || !validation.extension || !validation.category) {
        res.status(400).json({ error: validation.error ?? 'Niedozwolony plik' });
        return;
      }

      const id = crypto.randomUUID();
      const storedName = `${id}.${validation.extension}`;
      const safePath = resolveSafeFilePath(options.uploadsDir, storedName);

      await fs.mkdir(options.uploadsDir, { recursive: true });
      await fs.writeFile(safePath, req.file.buffer);

      const record = db.createFile({
        id,
        userId: req.user!.id,
        originalName: sanitizeDownloadFilename(req.file.originalname),
        storedName,
        mimeType: validation.mimeType,
        category: validation.category,
        size: req.file.size,
      });

      res.status(201).json({ file: toPublicFile(record) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
