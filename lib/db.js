import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
mkdirSync(path.join(DATA_DIR, 'photos'), { recursive: true });
export const db = new DatabaseSync(path.join(DATA_DIR, 'garavo.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN('owner','mechanic','admin')),
  name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, country TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cars(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), brand TEXT NOT NULL, model TEXT NOT NULL,
  type TEXT NOT NULL, year INTEGER NOT NULL, colour TEXT NOT NULL, plate TEXT, vin TEXT, removed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS mechanics(user_id INTEGER PRIMARY KEY REFERENCES users(id), workshop TEXT NOT NULL, area TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  skills TEXT NOT NULL, years INTEGER NOT NULL, refs TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','verified','suspended')), available INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), mime TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS estimates(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), car_id INTEGER NOT NULL REFERENCES cars(id), problem TEXT NOT NULL,
  answers TEXT NOT NULL, details TEXT, photo TEXT REFERENCES photos(id), causes TEXT NOT NULL, ranges TEXT NOT NULL, stop TEXT, note TEXT, source TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), estimate_id INTEGER NOT NULL REFERENCES estimates(id), country TEXT NOT NULL,
  area TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, when_at INTEGER, direct INTEGER NOT NULL DEFAULT 0, low INTEGER NOT NULL, high INTEGER NOT NULL, fixed INTEGER NOT NULL, fee INTEGER NOT NULL,
  status TEXT NOT NULL, mechanic_id INTEGER REFERENCES users(id), agreed INTEGER, fault TEXT, parts INTEGER, labour INTEGER, final INTEGER, fees_owed INTEGER NOT NULL DEFAULT 0,
  rating INTEGER, comment TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites(job_id INTEGER NOT NULL REFERENCES jobs(id), mechanic_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL, price INTEGER, km REAL NOT NULL,
  expires INTEGER NOT NULL, PRIMARY KEY(job_id, mechanic_id));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, job_id INTEGER NOT NULL, user_id INTEGER, what TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS jobs_owner ON jobs(owner_id); CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status); CREATE INDEX IF NOT EXISTS inv_mech ON invites(mechanic_id,status);
`);
// Later changes to the tables. Add new steps at the end; never edit one that has shipped.
const STEPS = [`
CREATE TABLE orgs(id INTEGER PRIMARY KEY, name TEXT NOT NULL, country TEXT NOT NULL, code TEXT NOT NULL UNIQUE, paid_until INTEGER NOT NULL, trial INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
CREATE TABLE members(user_id INTEGER PRIMARY KEY REFERENCES users(id), org_id INTEGER NOT NULL REFERENCES orgs(id), role TEXT NOT NULL CHECK(role IN('manager','driver')));
CREATE INDEX members_org ON members(org_id);
ALTER TABLE cars ADD COLUMN org_id INTEGER REFERENCES orgs(id);
ALTER TABLE cars ADD COLUMN photo TEXT REFERENCES photos(id);
CREATE INDEX cars_org ON cars(org_id);`,
`ALTER TABLE cars ADD COLUMN fuel TEXT;
ALTER TABLE cars ADD COLUMN gearbox TEXT;
ALTER TABLE cars ADD COLUMN mileage INTEGER;`];
for (let v = db.prepare('PRAGMA user_version').get().user_version; v < STEPS.length; v++) db.exec(`BEGIN;${STEPS[v]}PRAGMA user_version=${v + 1};COMMIT;`);
const cache = new Map();
const st = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = db.prepare(sql)); return s; };
export const get = (sql, ...a) => st(sql).get(...a);
export const all = (sql, ...a) => st(sql).all(...a);
export const run = (sql, ...a) => st(sql).run(...a);
export const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
