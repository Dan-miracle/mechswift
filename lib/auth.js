import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { get, run } from './db.js';
import { COUNTRIES } from './config.js';
import { bad } from './util.js';
const kdf = promisify(scrypt), sha = s => createHash('sha256').update(s).digest('hex');
const LIFE = 30 * 86400_000;
export const hashPass = async p => { const salt = randomBytes(16); return salt.toString('hex') + ':' + (await kdf(p, salt, 32)).toString('hex'); };
export const checkPass = async (p, stored) => { const [s, h] = (stored || '00:' + '00'.repeat(32)).split(':'); return timingSafeEqual(await kdf(p, Buffer.from(s, 'hex'), 32), Buffer.from(h, 'hex')) && !!stored; };
export function normalPhone(raw, cc) {
  if (!Object.hasOwn(COUNTRIES, cc)) throw bad('Choose your country.'); const c = COUNTRIES[cc];
  let s = String(raw ?? '').replace(/[\s()\-.]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  const fits = n => n.length >= c.min && n.length <= c.max;
  if (!s.startsWith('+')) {
    if (s.startsWith(c.dial) && s.length > c.max && fits(s.slice(c.dial.length))) s = s.slice(c.dial.length);
    else if (c.lead && s.startsWith(c.lead) && fits(s.slice(c.lead.length))) s = s.slice(c.lead.length); // some countries, such as Italy, keep the 0
    if (!fits(s)) throw bad('Check the phone number and the country.');
    s = '+' + c.dial + s;
  }
  if (!/^\+[1-9]\d{6,14}$/.test(s)) throw bad('Check the phone number.');
  return s;
}
export async function startSession(userId) {
  const t = randomBytes(32).toString('base64url');
  await run('DELETE FROM sessions WHERE expires<?', Date.now());
  await run('INSERT INTO sessions VALUES(?,?,?)', sha(t), userId, Date.now() + LIFE); return t;
}
export const cookie = (t, secure) => `mechswift=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${t ? LIFE / 1000 : 0}${secure ? '; Secure' : ''}`;
const token = req => /(?:^|;\s*)mechswift=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
export const currentUser = async req => { const t = token(req); return t && get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?', sha(t), Date.now()); };
export const endSession = async req => { const t = token(req); if (t) await run('DELETE FROM sessions WHERE hash=?', sha(t)); };
