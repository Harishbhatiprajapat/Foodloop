import * as fs from 'fs';
import * as path from 'path';
import { defineConfig } from 'drizzle-kit';

for (const envPath of [
  path.resolve(__dirname, '.env'),
  path.resolve(__dirname, '../../apps/api/.env'),
  path.resolve(__dirname, '../../.env'),
]) {
  if (fs.existsSync(envPath)) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      require('dotenv').config({ path: envPath });
    } catch {
      // Ignore if dotenv unavailable
    }
  }
}

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://foodloop_user:foodloop_password@localhost:5432/foodloop_db',
  },
  verbose: true,
  strict: true,
});
