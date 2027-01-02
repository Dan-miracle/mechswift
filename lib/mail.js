// Emails to mechanics, sent through Brevo. Off until BREVO_API_KEY and MAIL_FROM are set.
// An email never holds the owner's name, phone number, plate or exact location.
import { createHash, randomInt } from 'node:crypto';
import { all, get, run } from './db.js';
import { bad, limit } from './util.js';
import { APP_NAME, COUNTRIES, problem } from './config.js';

const KEY = process.env.BREVO_API_KEY, FROM = process.env.MAIL_FROM, API = process.env.BREVO_URL || 'https://api.brevo.com/v3/smtp/email';
const SITE = (process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000').replace(/\/$/, '');
export const mailOn = () => !!(KEY && FROM);
const sha = s => createHash('sha256').update(s).digest('hex');

async function send(to, subject, lines) {
  const r = await fetch(API, { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'api-key': KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: APP_NAME, email: FROM }, to: [{ email: to }], subject: subject.replace(/\s+/g, ' ').slice(0, 150), textContent: lines.filter(Boolean).join('\n\n') }) });
  if (!r.ok) throw new Error(`Brevo answered ${r.status}: ${(await r.text()).slice(0, 200).replaceAll(to, 'the address')}`); // the log must not hold people's addresses
}
const FOOT = `You get this because you asked for job alerts. To stop them, open My profile in ${APP_NAME}.`;
/** Sends an alert if this mechanic confirmed an email. A failed email never stops the job itself. */
async function alert(id, subject, lines) {
  if (!mailOn()) return; const u = await get("SELECT email FROM users WHERE id=? AND role='mechanic' AND email IS NOT NULL", id); if (!u) return;
  await send(u.email, subject, [...lines, `Open ${APP_NAME}: ${SITE}/app`, FOOT]);
}
export const tell = (...a) => alert(...a).catch(e => console.error('An email alert was not sent:', e.message));

/** Step 1: we email a code, so nobody can sign up someone else's address. */
export async function askEmail(user, raw) {
  if (!mailOn()) throw bad('Email alerts are not switched on yet.', 503);
  const email = String(raw ?? '').trim().toLowerCase(); if (email.length > 200 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;".]{2,}$/.test(email)) throw bad('Check the email address.');
  limit('mail' + user.id, 5, 3600_000); limit('mail' + email, 5, 3600_000);
  const code = String(randomInt(1e6)).padStart(6, '0'); await run('UPDATE users SET email_new=?,email_code=?,email_until=? WHERE id=?', email, sha(user.id + code), Date.now() + 900_000, user.id);
  try { await send(email, `Your ${APP_NAME} code is ${code}`, [`Enter this code in ${APP_NAME} to get job alerts at this address: ${code}`, 'It works for 15 minutes. If you did not ask for it, ignore this email.']); }
  catch (e) { console.error('A code was not sent:', e.message); throw bad('We could not send the email. Check the address and try again.', 502); }
  return {};
}
/** Step 2: the right code switches alerts on. */
export async function confirmEmail(user, code) {
  limit('code' + user.id, 8, 900_000);
  const ok = await get('UPDATE users SET email=email_new,email_new=NULL,email_code=NULL,email_until=NULL WHERE id=? AND email_code=? AND email_until>? RETURNING id', user.id, sha(user.id + String(code ?? '').trim()), Date.now());
  if (!ok) throw bad('That code is wrong or too old.'); return {};
}
export const stopEmail = async user => { await run('UPDATE users SET email=NULL,email_new=NULL,email_code=NULL,email_until=NULL WHERE id=?', user.id); return {}; };

const money = (n, cc) => COUNTRIES[cc].symbol + Number(n).toLocaleString('en');
/** Emails each new request once. Marking it first means two rounds can never send it twice. */
export async function mailInvites() {
  if (!mailOn()) return;
  const l = await all(`UPDATE invites i SET mailed=1 FROM jobs j, estimates e, cars c, users u WHERE j.id=i.job_id AND e.id=j.estimate_id AND c.id=e.car_id AND u.id=i.mechanic_id AND i.mailed=0 AND i.status='new' AND i.expires>? AND j.status='asking' AND u.email IS NOT NULL
    RETURNING i.mechanic_id,i.km,i.expires,j.area,j.country,j.low,j.high,j.fixed,j.when_at,e.problem,c.brand,c.model,c.year`, Date.now());
  await Promise.all(l.map(r => { const mins = Math.max(1, Math.round((r.expires - Date.now()) / 60_000)), car = `${r.brand} ${r.model} ${r.year}`;
    return tell(r.mechanic_id, `New job near you: ${problem(r.problem).name}, ${car}`, [`${problem(r.problem).name}\n${car}\n${r.area}, ${r.km} km away${r.when_at ? '\nBooked for later. See the time in the app.' : ''}`,
      r.high ? (r.fixed ? `The owner pays ${money(r.high, r.country)}.` : `The owner's range is ${money(r.low, r.country)} to ${money(r.high, r.country)}.`) : 'You set the price.', `Answer within ${mins >= 90 ? Math.round(mins / 60) + ' hours' : mins === 1 ? '1 minute' : mins + ' minutes'}, before it closes.`]); }));
}
// What an owner's decision means for the mechanic on the job.
export const NEWS = {
  choose: ['You got the job', 'The owner chose you. Open the app for their phone number and location.'], approve: ['Price approved, you can start', 'The owner approved your firm price. You can start the repair.'],
  refuse: ['The owner refused the price', 'Please do not start the repair. The app shows any call-out fee you are owed.'], another: ['The owner asked another mechanic', 'Please do not start the repair. The app shows any call-out fee you are owed.'], cancel: ['The job was cancelled', 'The owner cancelled this job. Please do not travel to it.'],
};
