import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(process.env.PORT || 4000),
  isProd: process.env.NODE_ENV === 'production',
  webUrl: (process.env.WEB_URL || 'http://localhost:5173').replace(/\/$/, ''),
  publicApiUrl: (process.env.PUBLIC_API_URL || '').replace(/\/$/, ''),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  /** Return password-reset codes in the API response (no SMS/email provider yet). Never enable in production. */
  showDevOtp: process.env.SHOW_DEV_OTP ? process.env.SHOW_DEV_OTP === 'true' : process.env.NODE_ENV !== 'production',
  jwtExpiresIn: '30d',
  uploadDir: path.resolve(__dirname, '..', process.env.UPLOAD_DIR || 'uploads'),
  webDist: path.resolve(__dirname, '../../web/dist'),
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    currency: (process.env.STRIPE_CURRENCY || 'usd').toLowerCase(),
  },
};

const EXAMPLE_SECRET = 'change-this-to-a-long-random-string'; // the placeholder in .env.example
if (config.isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET === EXAMPLE_SECRET)) {
  throw new Error('Set JWT_SECRET (at least 32 random characters) before running in production.');
}
