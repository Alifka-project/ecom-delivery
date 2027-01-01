import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { prisma } from './db.js';
import { HttpError } from './lib/errors.js';
import { cancelStaleUnpaidOrders } from './lib/orderFlow.js';
import { initRealtime } from './lib/realtime.js';
import adminRoutes from './routes/admin/index.js';
import authRoutes from './routes/auth.js';
import chatRoutes from './routes/chat.js';
import customerRoutes from './routes/customer.js';
import driverRoutes from './routes/driver.js';
import orderRoutes from './routes/orders.js';
import paymentRoutes, { stripeWebhook } from './routes/payments.js';
import publicRoutes from './routes/public.js';
import uploadRoutes from './routes/upload.js';
import vendorRoutes from './routes/vendor.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(cors({ origin: true, credentials: true }));

// Stripe needs the raw body to verify webhook signatures
app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }), stripeWebhook);
app.use(express.json({ limit: '2mb' }));

fs.mkdirSync(config.uploadDir, { recursive: true });
app.use(
  '/uploads',
  express.static(config.uploadDir, {
    maxAge: '7d',
    setHeaders: (res, file) => {
      if (!/\.(jpe?g|png|webp|gif|pdf)$/i.test(file)) res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    },
  }),
);

app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));
app.use('/api', publicRoutes);
app.use('/api', authRoutes);
app.use('/api', uploadRoutes);
app.use('/api', paymentRoutes);
app.use('/api', chatRoutes);
app.use('/api', orderRoutes);
app.use('/api', vendorRoutes);
app.use('/api', driverRoutes);
app.use('/api', adminRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: { message: 'Endpoint not found', code: 'not_found' } }));

// Serve the built web app in production (single deployable)
if (fs.existsSync(config.webDist)) {
  app.use(express.static(config.webDist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(config.webDist, 'index.html')));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { message: err.message, code: err.code, details: err.details } });
  }
  const e = err as { code?: string; message?: string; type?: string };
  if (e?.type === 'entity.parse.failed') return res.status(400).json({ error: { message: 'Invalid JSON body', code: 'bad_request' } });
  if (e?.code === 'P2025') return res.status(404).json({ error: { message: 'Record not found', code: 'not_found' } });
  if (e?.code === 'P2002') return res.status(409).json({ error: { message: 'A record with these details already exists', code: 'conflict' } });
  if (e?.code === 'P2003') return res.status(409).json({ error: { message: 'This record is in use and cannot be removed', code: 'conflict' } });
  console.error(err);
  res.status(500).json({ error: { message: 'Something went wrong. Please try again.', code: 'server_error' } });
});

const server = http.createServer(app);
initRealtime(server);

server.listen(config.port, () => {
  console.log(`\n  Martly API running on http://localhost:${config.port}`);
  console.log(`  Payment gateway: ${config.stripe.secretKey ? 'Stripe Checkout' : 'built-in sandbox'}\n`);
});

setInterval(() => cancelStaleUnpaidOrders().catch((e) => console.error(e)), 60_000);

const shutdown = async () => {
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
