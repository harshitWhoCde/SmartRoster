import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/smart_roster'),
  JWT_SECRET: z.string().min(16).default('dev_only_replace_with_32_plus_char_secret_key'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(200),
  SEED_ADMIN_NAME: z.string().min(2).optional(),
  SEED_ADMIN_EMAIL: z.string().email().optional(),
  SEED_ADMIN_PASSWORD: z.string().min(8).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  const missingProd = [];
  if (!process.env.MONGODB_URI) missingProd.push('MONGODB_URI');
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('dev_only')) {
    missingProd.push('JWT_SECRET');
  }
  if (!process.env.CLIENT_URL) missingProd.push('CLIENT_URL');

  if (missingProd.length > 0) {
    console.error(
      `Missing or unsafe production environment variables: ${missingProd.join(', ')}`
    );
    process.exit(1);
  }
}

export const env = parsed.data;
