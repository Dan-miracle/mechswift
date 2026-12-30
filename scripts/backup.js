// npm run backup -- /path/to/folder : safe copy of the live database. Copy DATA_DIR/photos as well.
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { db } from '../lib/db.js';
const to = process.argv[2]; if (!to) { console.error('Use: npm run backup -- <folder>'); process.exit(1); }
mkdirSync(to, { recursive: true }); const f = path.resolve(to, `garavo-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
db.prepare('VACUUM INTO ?').run(f); console.log('Saved', f);
