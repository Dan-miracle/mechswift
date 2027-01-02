// Each test file gets an empty database: in memory by default, or a new one on the Postgres server in TEST_DATABASE_URL.
import { randomBytes } from 'node:crypto';
process.env.DATA_DIR = 'memory'; process.env.PORT = '0'; process.env.ADMIN_PHONE = '01000000099'; process.env.ADMIN_PASSWORD = 'admin-pass-1'; delete process.env.ANTHROPIC_API_KEY; delete process.env.BREVO_API_KEY; delete process.env.DATABASE_URL;
if (process.env.TEST_DATABASE_URL) {
  const { default: pg } = await import('pg'), name = 'mechswift_test_' + randomBytes(6).toString('hex'), c = new pg.Client(process.env.TEST_DATABASE_URL);
  await c.connect(); await c.query('CREATE DATABASE ' + name); await c.end(); const u = new URL(process.env.TEST_DATABASE_URL); u.pathname = '/' + name; process.env.DATABASE_URL = u.href;
}
export const stop = async server => { const { sweep } = await import('../lib/jobs.js'), { close } = await import('../lib/db.js'); server.close(); server.closeAllConnections(); await sweep().catch(() => {}); await close(); };
