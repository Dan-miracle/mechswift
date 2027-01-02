import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { add, all, close, get, ref, run, tx } from './lib/db.js';
import { bad, text, int, limit } from './lib/util.js';
import { COUNTRIES, FUELS, GEARBOXES, STARTED, DRIVES, problem, publicConfig, APP_NAME } from './lib/config.js';
import { findPlace, nearestPlace, searchPlaces } from './lib/places.js';
import { hashPass, checkPass, normalPhone, startSession, cookie, currentUser, endSession } from './lib/auth.js';
import { makeEstimate, aiOn } from './lib/estimate.js';
import { member, orgState, createOrg, joinOrg, leaveOrg, setMember, newCode, carFor, adminOrgs, repairs } from './lib/orgs.js';
import { askEmail, confirmEmail, mailOn, stopEmail, tell } from './lib/mail.js';
import { act, createJob, sweep, nearby, ownerJobs, mechInvites, mechJobs, adminJobs, canSeeFile, profile } from './lib/jobs.js';
import { application, applications, saveProfile, saveSkills, addQualification, removeQualification, saveRefs, submit, review, recordPayment } from './lib/mechanics.js';

const PROD = process.env.NODE_ENV === 'production', PUB = path.join(import.meta.dirname, 'public');
const PAGES = { '/': 'site.html', '/app': 'index.html', '/mechanics': 'mechanics.html', '/credits': 'credits.html' };
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const IP = process.env.CLIENT_IP_HEADER?.toLowerCase(); // the header your host fills in with the visitor's address
const ip = req => (IP && req.headers[IP]) || (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;

function place(b, cc) {
  const a = findPlace(cc, b.area);
  if (b.lat != null && b.lng != null) { const lat = Number(b.lat), lng = Number(b.lng); if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw bad('Location is not valid.'); const n = nearestPlace(cc, lat, lng); return { area: n ? `Near ${n.label}` : 'Current location', lat, lng }; }
  if (!a) throw bad('Choose your area from the list, or use your exact location.'); return { area: a.label, lat: a.lat, lng: a.lng };
}
const KINDS = { photo: /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/, certificate: /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/ };
async function saveFile(user, data, kind) {
  limit('ph' + user.id, 40, 86400_000);
  const m = KINDS[kind].exec(data || ''); if (!m) throw bad(kind === 'photo' ? 'Use a JPG, PNG or WebP photo.' : 'Use a photo or a PDF.');
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 4_000_000) throw bad('That file is too large. Use one under 4 MB.');
  const id = randomBytes(18).toString('base64url'); await run('INSERT INTO files VALUES(?,?,?,?,?,?)', id, user.id, kind, m[1], buf, Date.now()); return { id };
}
const R = {
  'GET /api/config': () => ({ ...publicConfig(), ai: aiOn(), mail: mailOn() }),
  'POST /api/register': async ({ b, req, res }) => {
    limit('reg' + ip(req), 20, 3600_000);
    if (!Object.hasOwn(COUNTRIES, b.country)) throw bad('Choose your country.');
    const role = b.role === 'mechanic' ? 'mechanic' : 'owner', name = text(b.name, 'Your name'), phone = normalPhone(b.phone, b.country), pass = await hashPass(text(b.password, 'Password', 200, 8));
    if (await get('SELECT 1 FROM users WHERE phone=?', phone)) throw bad('That phone number already has an account. Sign in instead.', 409);
    const id = await tx(async () => { const i = await add('INSERT INTO users(role,name,phone,pass,country,created) VALUES(?,?,?,?,?,?)', role, name, phone, pass, b.country, Date.now()); if (role === 'mechanic') await run('INSERT INTO mechanics(user_id) VALUES(?)', i); return i; });
    res.setHeader('Set-Cookie', cookie(await startSession(id), PROD)); return {};
  },
  'POST /api/login': async ({ b, req, res }) => {
    const phone = normalPhone(b.phone, b.country); limit('in' + ip(req), 40, 900_000); limit('in' + phone, 8, 900_000);
    const u = await get('SELECT * FROM users WHERE phone=?', phone);
    if (!await checkPass(String(b.password ?? '').slice(0, 200), u?.pass)) throw bad('Phone number or password is wrong.', 401);
    res.setHeader('Set-Cookie', cookie(await startSession(u.id), PROD)); return {};
  },
  'POST /api/logout': async ({ req, res }) => { await endSession(req); res.setHeader('Set-Cookie', cookie('', PROD)); return {}; },
  'GET /api/state': async ({ user }) => {
    if (!user) return { me: null };
    const me = { now: Date.now(), id: user.id, role: user.role, name: user.name, phone: user.phone, country: user.country };
    if (user.role === 'owner') { const [cars, jobs, org] = await Promise.all([all('SELECT id,brand,model,type,year,colour,plate,vin,fuel,gearbox,mileage,photo,org_id IS NOT NULL company FROM cars WHERE removed=0 AND ((org_id IS NULL AND user_id=?1) OR org_id=(SELECT org_id FROM members WHERE user_id=?1)) ORDER BY id', user.id), ownerJobs(user.id), orgState(user.id)]); return { me, cars, jobs, org }; }
    if (user.role === 'mechanic') { Object.assign(me, { email: user.email, emailNew: user.email_until > Date.now() ? user.email_new : null }); const mech = await application(user.id), [invites, jobs] = await Promise.all([mech.status === 'verified' ? mechInvites(user.id) : [], mechJobs(user.id)]); return { me, mech, invites, jobs }; }
    const [mechanics, jobs, owners, orgs] = await Promise.all([applications(), adminJobs(100), get("SELECT COUNT(*) n FROM users WHERE role='owner'"), adminOrgs()]); return { me, mechanics, jobs, owners: owners.n, orgs };
  },
  'POST /api/cars': need('owner', async ({ b, user }) => {
    if (!['s', 'u', 'h', 'p', 'v'].includes(b.type)) throw bad('Choose a body type.');
    const m = await member(user.id), org = b.company ? m?.org_id : null; if (b.company && m?.role !== 'manager') throw bad('Only a manager can add company vehicles.', 403);
    if ((org ? await get('SELECT COUNT(*) n FROM cars WHERE removed=0 AND org_id=?', org) : await get('SELECT COUNT(*) n FROM cars WHERE removed=0 AND org_id IS NULL AND user_id=?', user.id)).n >= (org ? 1000 : 50)) throw bad('Your garage is full.');
    return { id: await add('INSERT INTO cars(org_id,user_id,brand,model,type,year,colour,plate,vin) VALUES(?,?,?,?,?,?,?,?,?)', org, user.id, text(b.brand, 'Make', 40), text(b.model, 'Model', 40), b.type, int(b.year, 'Year', 1950, new Date().getFullYear() + 1), text(b.colour, 'Colour', 20), String(b.plate || '').trim().slice(0, 12), String(b.vin || '').trim().slice(0, 17)) };
  }),
  'POST /api/cars/details': need('owner', async ({ b, user }) => {
    const c = await carFor(user.id, b.id, true), one = (v, list, label) => { if (!v) return null; if (!list.includes(v)) throw bad(`${label} is not valid.`); return v; };
    await run('UPDATE cars SET year=?,colour=?,plate=?,vin=?,fuel=?,gearbox=?,mileage=? WHERE id=?', int(b.year, 'Year', 1950, new Date().getFullYear() + 1), text(b.colour, 'Colour', 20), String(b.plate || '').trim().slice(0, 12), String(b.vin || '').trim().slice(0, 17),
      one(b.fuel, FUELS, 'Fuel'), one(b.gearbox, GEARBOXES, 'Gearbox'), b.mileage === '' || b.mileage == null ? null : int(b.mileage, 'Mileage', 0, 3_000_000), c.id); return {};
  }),
  'POST /api/cars/remove': need('owner', async ({ b, user }) => { await run('UPDATE cars SET removed=1 WHERE id=?', (await carFor(user.id, b.id, true)).id); return {}; }),
  'POST /api/cars/photo': need('owner', async ({ b, user }) => { const c = await carFor(user.id, b.id, true), p = b.photo ? await get("SELECT id FROM files WHERE id=? AND user_id=? AND kind='photo'", String(b.photo), user.id) : null; if (b.photo && !p) throw bad('Add the photo again.'); await run('UPDATE cars SET photo=? WHERE id=?', p?.id ?? null, c.id); return {}; }),
  'POST /api/org': need('owner', ({ b, user }) => { limit('org' + user.id, 5, 86400_000); return createOrg(user, text(b.name, 'Company name')); }),
  'POST /api/org/join': need('owner', ({ b, user }) => { limit('code' + user.id, 10, 3600_000); return joinOrg(user, b.code); }),
  'POST /api/org/leave': need('owner', ({ user }) => leaveOrg(user.id)),
  'POST /api/org/member': need('owner', ({ b, user }) => setMember(user.id, ref(b.id), b.role)),
  'POST /api/org/code': need('owner', ({ user }) => newCode(user.id)),
  'POST /api/photos': need('owner', ({ b, user }) => saveFile(user, b.data, 'photo')),
  'POST /api/certificates': need('mechanic', ({ b, user }) => saveFile(user, b.data, 'certificate')),
  'POST /api/estimates': need('owner', async ({ b, user }) => {
    limit('est' + user.id, 60, 86400_000);
    const p = problem(b.problem), car = await carFor(user.id, b.carId); if (!p) throw bad('Choose a problem.');
    const answers = Array.isArray(b.answers) ? b.answers : []; if (answers.length !== p.questions.length || !p.questions.every((q, i) => q[1].includes(answers[i]))) throw bad('Answer every question.');
    const details = p.describe ? text(b.details, 'Description', 600, 5) : String(b.details || '').trim().slice(0, 600), guess = String(b.guess || '').trim().slice(0, 200) || null, pick = (v, l) => { if (v && !l.includes(v)) throw bad('Choose one of the answers.'); return v || null; }, started = pick(b.started, STARTED), drives = pick(b.drives, DRIVES);
    const photo = b.photo ? await get("SELECT * FROM files WHERE id=? AND user_id=? AND kind='photo'", String(b.photo), user.id) : null;
    const e = await makeEstimate({ problemId: p.id, country: user.country, car, answers, details, guess, started, drives, photo });
    const id = await add('INSERT INTO estimates(user_id,car_id,problem,answers,details,photo,causes,ranges,stop,note,source,created,guess,started,drives) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', user.id, car.id, p.id, JSON.stringify(answers), details || null, photo?.id ?? null, JSON.stringify(e.causes), JSON.stringify(e.ranges), e.stop, e.note, e.source, Date.now(), guess, started, drives);
    return { id, ...e };
  }),
  'POST /api/areas': need('any', ({ b, user }) => searchPlaces(user.country, b.q)),
  'POST /api/nearby': need('owner', ({ b, user }) => { const p = place(b, user.country); return nearby(user.country, p.lat, p.lng, problem(b.problem)?.id); }),
  'POST /api/jobs': need('owner', async ({ b, user }) => {
    limit('job' + user.id, 40, 86400_000);
    const e = await get('SELECT * FROM estimates WHERE id=? AND user_id=?', ref(b.estimateId), user.id); if (!e) throw bad('Start again from the problem list.'); await carFor(user.id, e.car_id);
    const ranges = JSON.parse(e.ranges), range = ranges[ranges.length === 1 ? 0 : Number(b.range)]; if (!range) throw bad('Choose a price range.');
    let whenAt = null; if (b.whenAt) { whenAt = int(b.whenAt, 'Date and time', Date.now() + 1800_000, Date.now() + 60 * 86400_000); }
    return { id: await createJob(user, e, { ...place(b, user.country), whenAt, range, mechanicId: b.mechanicId ? int(b.mechanicId, 'Mechanic', 1, 1e12) : null, fee: COUNTRIES[user.country].fee, fixed: !!problem(e.problem).fixed }) };
  }),
  'POST /api/act': need('any', async ({ b, user }) => { await act(user, ref(b.jobId), String(b.action), b); return {}; }),
  'POST /api/available': need('mechanic', async ({ b, user }) => { if ((await get('SELECT status FROM mechanics WHERE user_id=?', user.id)).status !== 'verified') throw bad('You can switch this on once you are verified.', 403); await run('UPDATE mechanics SET available=? WHERE user_id=?', b.on ? 1 : 0, user.id); return {}; }),
  'POST /api/mechanic': need('owner', ({ b }) => profile(ref(b.id))),
  'POST /api/join/profile': need('mechanic', async ({ b, user }) => { await saveProfile(user.id, b, place(b, user.country)); return {}; }),
  'POST /api/join/skills': need('mechanic', async ({ b, user }) => { await saveSkills(user.id, b); return {}; }),
  'POST /api/join/qualification': need('mechanic', ({ b, user }) => addQualification(user.id, b)),
  'POST /api/join/qualification/remove': need('mechanic', async ({ b, user }) => { await removeQualification(user.id, b.id); return {}; }),
  'POST /api/join/references': need('mechanic', async ({ b, user }) => { await saveRefs(user, b); return {}; }),
  'POST /api/join/submit': need('mechanic', async ({ user }) => { await submit(user.id); return {}; }),
  'POST /api/email': need('mechanic', ({ b, user }) => askEmail(user, b.email)),
  'POST /api/email/confirm': need('mechanic', ({ b, user }) => confirmEmail(user, b.code)),
  'POST /api/email/off': need('mechanic', ({ user }) => stopEmail(user)),
  'POST /api/admin/review': need('admin', async ({ b, user }) => { const r = await review(user, b); if (b.decision === 'verify') tell(ref(b.id), 'You are verified', ['You can now get repair requests near your workshop. Switch on "Available now" in the app to start.']); if (b.decision === 'back') tell(ref(b.id), 'Please change your application', ['We need one change before we can verify you. The app shows what it is.']); return r; }),
  'POST /api/admin/fee': need('admin', ({ b, user }) => recordPayment(user, b)),
  'POST /api/admin/password': need('admin', async ({ b, user }) => { const u = await get('SELECT * FROM users WHERE phone=?', normalPhone(b.phone, b.country)); if (!u) throw bad('No account has that number.', 404); const h = await hashPass(text(b.password, 'Password', 200, 8)); await tx(async () => { await run('UPDATE users SET pass=? WHERE id=?', h, u.id); await run('DELETE FROM sessions WHERE user_id=? AND user_id!=?', u.id, user.id); }); return {}; }),
};
function need(role, fn) { return c => { if (!c.user) throw bad('Sign in first.', 401); if (role !== 'any' && c.user.role !== role) throw bad('Not allowed.', 403); return fn(c); }; }

const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
const toCsv = L => '\ufeff' + L.map(r => r.map(csvCell).join(',')).join('\r\n');
async function csv() {
  const L = [['job', 'date', 'country', 'area', 'car', 'year', 'problem', 'owner_guess', 'first_suggestion', 'suggested_by', 'range_low', 'range_high', 'agreed', 'actual_fault', 'parts', 'labour', 'final', 'our_fee', 'status', 'workshop', 'rating']];
  for (const j of await adminJobs()) L.push([j.id, new Date(j.created).toISOString(), j.country, j.area, j.car.brand + ' ' + j.car.model, j.car.year, problem(j.problem)?.name, j.guess, j.causes[0]?.[0], j.source, j.low, j.high, j.agreed, j.fault, j.parts, j.labour, j.final, j.commission, j.status, j.workshop, j.rating]);
  return toCsv(L);
}
async function body(req) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw bad('Send JSON.', 415);
  const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) throw bad('Not allowed.', 403);
  const c = []; let n = 0; for await (const x of req) { if ((n += x.length) > 6_000_000) throw bad('Too large.', 413); c.push(x); }
  try { const v = JSON.parse(Buffer.concat(c).toString() || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch {} throw bad('Not valid JSON.');
}
export const server = http.createServer(async (req, res) => {
  for (const k in HEAD) res.setHeader(k, HEAD[k]); if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  const send = (s, d, t = 'application/json') => { res.writeHead(s, { 'Content-Type': t + ((t.startsWith('image/') && t !== 'image/svg+xml') || t === 'application/pdf' ? '' : '; charset=utf-8') }); res.end(typeof d === 'string' || Buffer.isBuffer(d) ? d : JSON.stringify(d)); };
  try {
    const url = new URL(req.url, 'http://x').pathname, route = Object.hasOwn(R, `${req.method} ${url}`) && R[`${req.method} ${url}`];
    if (url.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store'); const user = await currentUser(req);
      if (req.method === 'GET' && url === '/api/admin/jobs.csv') { if (user?.role !== 'admin') throw bad('Not allowed.', 403); res.setHeader('Content-Disposition', 'attachment; filename="mechswift-jobs.csv"'); return send(200, await csv(), 'text/csv'); }
      if (req.method === 'GET' && url === '/api/org/repairs.csv') { if (!user) throw bad('Sign in first.', 401); res.setHeader('Content-Disposition', 'attachment; filename="mechswift-repairs.csv"'); return send(200, toCsv(await repairs(user.id)), 'text/csv'); }
      if (req.method === 'GET' && url.startsWith('/api/files/')) {
        const id = url.slice(11), f = user && await get('SELECT id,user_id,kind,mime FROM files WHERE id=?', id); if (!f || !await canSeeFile(user, f)) throw bad('Not found.', 404);
        if (f.mime === 'application/pdf') res.setHeader('Content-Disposition', 'attachment; filename="certificate.pdf"'); return send(200, Buffer.from((await get('SELECT data FROM files WHERE id=?', id)).data), f.mime);
      }
      if (!route) throw bad('Not found.', 404);
      return send(200, await route({ req, res, user, b: req.method === 'POST' ? await body(req) : {} }));
    }
    if (req.method !== 'GET') throw bad('Not found.', 404);
    if (url === '/healthz') { await get('SELECT 1'); return send(200, { ok: true }); }
    const f = path.join(PUB, PAGES[url] || path.normalize(url)); if (!f.startsWith(PUB + path.sep) || !TYPES[path.extname(f)]) throw bad('Not found.', 404);
    let file = await readFile(f).catch(() => { throw bad('Not found.', 404); }); if (APP_NAME !== 'MechSwift' && /\.(html|webmanifest)$/.test(f)) file = file.toString().replaceAll('MechSwift', APP_NAME); res.setHeader('Cache-Control', /\.(jpg|webp|png)$/.test(f) ? 'public, max-age=604800' : 'no-cache'); send(200, file, TYPES[path.extname(f)]);
  } catch (e) { if (e.code === '23505') e = bad('That already exists.', 409); if (!e.public) console.error(e); if (!res.headersSent) send(e.public ? e.status : 500, { error: e.public ? e.message : 'Something went wrong. Try again.' }); }
});
if (process.env.ADMIN_PHONE && process.env.ADMIN_PASSWORD && !await get("SELECT 1 FROM users WHERE role='admin'")) {
  const cc = process.env.ADMIN_COUNTRY || 'NG'; await run("INSERT INTO users(role,name,phone,pass,country,created) VALUES('admin','Admin',?,?,?,?)", normalPhone(process.env.ADMIN_PHONE, cc), await hashPass(text(process.env.ADMIN_PASSWORD, 'ADMIN_PASSWORD', 200, 8)), cc, Date.now());
}
setInterval(() => sweep().catch(e => console.error('Could not check waiting jobs:', e.message)), 5000).unref();
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. ${APP_NAME} may already be running in another window.` : e); process.exit(1); });
const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`${APP_NAME} is running: http://localhost:${server.address().port}  (AI ${aiOn() ? 'on' : 'off, using question rules'})`));
for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { server.close(() => close().finally(() => process.exit(0))); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
