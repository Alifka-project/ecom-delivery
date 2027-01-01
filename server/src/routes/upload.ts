import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { badRequest } from '../lib/errors.js';
import { rateLimit } from '../lib/rateLimit.js';
import { randomCode } from '../lib/util.js';

/** Allowed types and the extension each is stored with (never the client's file name, so nothing is served as HTML). */
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'application/pdf': '.pdf',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const month = new Date().toISOString().slice(0, 7);
    const dir = path.join(config.uploadDir, month);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomCode(8).toLowerCase()}${EXTENSIONS[file.mimetype] ?? '.bin'}`),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in EXTENSIONS),
});

const router = Router();

/** Upload a single file (field name "file"). Returns a relative URL under /uploads. */
router.post('/upload', rateLimit({ max: 60, windowMs: 15 * 60_000, what: 'uploads' }), upload.single('file'), (req, res) => {
  if (!req.file) throw badRequest('Please choose an image (JPG, PNG, WEBP, GIF) or PDF up to 5 MB');
  const rel = path.relative(config.uploadDir, req.file.path).split(path.sep).join('/');
  const url = `/uploads/${rel}`;
  res.status(201).json({ url: config.publicApiUrl ? `${config.publicApiUrl}${url}` : url });
});

export default router;
