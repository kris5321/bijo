import { Router } from 'express';
import multer from 'multer';
import type { AppDatabase } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { MAX_FILE_SIZE_BYTES } from '../security/fileValidator.js';
import { FileValidationError, saveUploadedFile } from '../services/fileService.js';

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

      const saved = await saveUploadedFile(db, options.uploadsDir, req.user!.id, req.file);
      res.status(201).json({ file: saved });
    } catch (err) {
      if (err instanceof FileValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  return router;
}
