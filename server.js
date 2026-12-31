import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { all, get, run, tx, DATA_DIR } from './lib/db.js';
import { bad, text, int, limit } from './lib/util.js';
import { COUNTRIES, PROBLEMS, SKILLS, FUELS, GEARBOXES, problem, publicConfig, APP_NAME } from './lib/config.js';
import { hashPass, checkPass, normalPhone, startSession, cookie, currentUser, endSession } from './lib/auth.js';
import { makeEstimate, aiOn } from './lib/estimate.js';
import { member, orgState, createOrg, joinOrg, leaveOrg, setMember, newCode, carFor, checkPlan, adminOrgs, addMonths, repairs } from './lib/orgs.js';
import { act, createJob, sweep, nearby, ownerJobs, mechInvites, mechJobs, adminJobs, canSeePhoto } from './lib/jobs.js';

const PROD = process.env.NODE_ENV === 'production', PUB = path.join(import.meta.dirname, 'public');
const PAGES = { '/': 'site.html', '/app': 'index.html', '/credits': 'credits.html' };
const TYPES = { '.webp': 'image/webp', '.txt': 'text/plain', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const ip = req => (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;

function place(b, cc) {
  const a = COUNTRIES[cc].areas.find(x => x[0] === b.area);
  if (b.lat != null && b.lng != null) { const lat = Number(b.lat), lng = Number(b.lng); if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw bad('Location is not valid.'); return { area: a ? `Near ${a[0]}` : 'Current location', lat, lng }; }
  if (!a) throw bad('Choose your area.'); return { area: a[0], lat: a[1], lng: a[2] };
}
function saveMechanic(id, b, cc) {
  const p = place(b, cc), skills = (Array.isArray(b.skills) ? b.skills : []).filter(s => SKILLS.includes(s)); if (!skills.length) throw bad('Choose at least one kind of work.');
  run(`INSERT INTO mechanics(user_id,workshop,area,lat,lng,skills,years,refs) VALUES(?,?,?,?,?,?,?,?)`, id, text(b.workshop, 'Workshop name'), p.area.replace(/^Near /, ''), p.lat, p.lng, JSON.stringify(skills), int(b.years, 'Years of experience', 0, 70), text(b.refs, 'Customer references', 500, 10));
}
const R = {
  'GET /api/config': () => ({ ...publicConfig(), ai: aiOn() }),
  'POST /api/register': async ({ b, req, res }) => {
    limit('reg' + ip(req), 20, 3600_000);
    if (!COUNTRIES[b.country]) throw bad('Choose your country.');
    const role = b.role === 'mechanic' ? 'mechanic' : 'owner', name = text(b.name, 'Your name'), phone = normalPhone(b.phone, b.country), pass = await hashPass(text(b.password, 'Password', 200, 8));
    if (get('SELECT 1 FROM users WHERE phone=?', phone)) throw bad('That phone number already has an account. Sign in instead.', 409);
    const id = tx(() => { const i = Number(run('INSERT INTO users(role,name,phone,pass,country,created) VALUES(?,?,?,?,?,?)', role, name, phone, pass, b.country, Date.now()).lastInsertRowid); if (role === 'mechanic') saveMechanic(i, b, b.country); return i; });
    res.setHeader('Set-Cookie', cookie(startSession(id), PROD)); return {};
  },
  'POST /api/login': async ({ b, req, res }) => {
    const phone = normalPhone(b.phone, b.country); limit('in' + ip(req), 40, 900_000); limit('in' + phone, 8, 900_000);
    const u = get('SELECT * FROM users WHERE phone=?', phone);
    if (!await checkPass(String(b.password ?? '').slice(0, 200), u?.pass)) throw bad('Phone number or password is wrong.', 401);
    res.setHeader('Set-Cookie', cookie(startSession(u.id), PROD)); return {};
  },
  'POST /api/logout': ({ req, res }) => { endSession(req); res.setHeader('Set-Cookie', cookie('', PROD)); return {}; },
  'GET /api/state': ({ user }) => {
    if (!user) return { me: null }; sweep();
    const me = { now: Date.now(), id: user.id, role: user.role, name: user.name, phone: user.phone, country: user.country };
    if (user.role === 'owner') return { me, cars: all('SELECT id,brand,model,type,year,colour,plate,vin,fuel,gearbox,mileage,photo,org_id IS NOT NULL company FROM cars WHERE removed=0 AND ((org_id IS NULL AND user_id=?) OR org_id=?) ORDER BY id', user.id, member(user.id)?.org_id ?? 0), jobs: ownerJobs(user.id), org: orgState(user.id) };
    if (user.role === 'mechanic') { const m = get('SELECT * FROM mechanics WHERE user_id=?', user.id); return { me, mech: { ...m, skills: JSON.parse(m.skills), available: !!m.available }, invites: m.status === 'verified' ? mechInvites(user.id) : [], jobs: mechJobs(user.id) }; }
    return { me, mechanics: all('SELECT u.id,u.name,u.phone,u.country,u.created,m.* FROM mechanics m JOIN users u ON u.id=m.user_id ORDER BY u.id DESC').map(m => ({ ...m, skills: JSON.parse(m.skills) })), jobs: adminJobs().slice(0, 100), owners: get("SELECT COUNT(*) n FROM users WHERE role='owner'").n, orgs: adminOrgs() };
  },
  'POST /api/cars': need('owner', ({ b, user }) => {
    if (!['s', 'u', 'h', 'p', 'v'].includes(b.type)) throw bad('Choose a body type.');
    const m = member(user.id), org = b.company ? m?.org_id : null; if (b.company && m?.role !== 'manager') throw bad('Only a manager can add company vehicles.', 403);
    if (get('SELECT COUNT(*) n FROM cars WHERE removed=0 AND (CASE WHEN ?1 IS NULL THEN org_id IS NULL AND user_id=?2 ELSE org_id=?1 END)', org, user.id).n >= (org ? 1000 : 50)) throw bad('Your garage is full.');
    return { id: Number(run('INSERT INTO cars(org_id,user_id,brand,model,type,year,colour,plate,vin) VALUES(?,?,?,?,?,?,?,?,?)', org, user.id, text(b.brand, 'Make', 40), text(b.model, 'Model', 40), b.type, int(b.year, 'Year', 1950, new Date().getFullYear() + 1), text(b.colour, 'Colour', 20), String(b.plate || '').trim().slice(0, 12), String(b.vin || '').trim().slice(0, 17)).lastInsertRowid) };
  }),
  'POST /api/cars/details': need('owner', ({ b, user }) => {
    const c = carFor(user.id, b.id, true), one = (v, list, label) => { if (!v) return null; if (!list.includes(v)) throw bad(`${label} is not valid.`); return v; };
    run('UPDATE cars SET year=?,colour=?,plate=?,vin=?,fuel=?,gearbox=?,mileage=? WHERE id=?', int(b.year, 'Year', 1950, new Date().getFullYear() + 1), text(b.colour, 'Colour', 20), String(b.plate || '').trim().slice(0, 12), String(b.vin || '').trim().slice(0, 17),
      one(b.fuel, FUELS, 'Fuel'), one(b.gearbox, GEARBOXES, 'Gearbox'), b.mileage === '' || b.mileage == null ? null : int(b.mileage, 'Mileage', 0, 3_000_000), c.id); return {};
  }),
  'POST /api/cars/remove': need('owner', ({ b, user }) => { run('UPDATE cars SET removed=1 WHERE id=?', carFor(user.id, b.id, true).id); return {}; }),
  'POST /api/cars/photo': need('owner', ({ b, user }) => { const c = carFor(user.id, b.id, true), p = b.photo ? get('SELECT id FROM photos WHERE id=? AND user_id=?', String(b.photo), user.id) : null; if (b.photo && !p) throw bad('Add the photo again.'); run('UPDATE cars SET photo=? WHERE id=?', p?.id ?? null, c.id); return {}; }),
  'POST /api/org': need('owner', ({ b, user }) => { limit('org' + user.id, 5, 86400_000); return createOrg(user, text(b.name, 'Company name')); }),
  'POST /api/org/join': need('owner', ({ b, user }) => { limit('code' + user.id, 10, 3600_000); return joinOrg(user, b.code); }),
  'POST /api/org/leave': need('owner', ({ user }) => leaveOrg(user.id)),
  'POST /api/org/member': need('owner', ({ b, user }) => setMember(user.id, Number(b.id) || 0, b.role)),
  'POST /api/org/code': need('owner', ({ user }) => newCode(user.id)),
  'POST /api/photos': need('owner', async ({ b, user }) => {
    limit('ph' + user.id, 40, 86400_000);
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.data || ''); if (!m) throw bad('Use a JPG, PNG or WebP photo.');
    const buf = Buffer.from(m[2], 'base64'); if (buf.length > 4_000_000) throw bad('That photo is too large.');
    const id = randomBytes(18).toString('base64url'); await writeFile(path.join(DATA_DIR, 'photos', id), buf); run('INSERT INTO photos VALUES(?,?,?,?)', id, user.id, m[1], Date.now()); return { id };
  }),
  'POST /api/estimates': need('owner', async ({ b, user }) => {
    limit('est' + user.id, 60, 86400_000);
    const p = problem(b.problem), car = carFor(user.id, b.carId); if (!p) throw bad('Choose a problem.'); checkPlan(car);
    const answers = Array.isArray(b.answers) ? b.answers : []; if (answers.length !== p.questions.length || !p.questions.every((q, i) => q[1].includes(answers[i]))) throw bad('Answer every question.');
    const details = p.describe ? text(b.details, 'Description', 600, 5) : String(b.details || '').trim().slice(0, 600);
    const photo = b.photo ? get('SELECT * FROM photos WHERE id=? AND user_id=?', String(b.photo), user.id) : null;
    const e = await makeEstimate({ problemId: p.id, country: user.country, car, answers, details, photo });
    const id = Number(run('INSERT INTO estimates(user_id,car_id,problem,answers,details,photo,causes,ranges,stop,note,source,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', user.id, car.id, p.id, JSON.stringify(answers), details || null, photo?.id ?? null, JSON.stringify(e.causes), JSON.stringify(e.ranges), e.stop, e.note, e.source, Date.now()).lastInsertRowid);
    return { id, ...e };
  }),
  'POST /api/nearby': need('owner', ({ b, user }) => { const p = place(b, user.country); return nearby(user.country, p.lat, p.lng); }),
  'POST /api/jobs': need('owner', ({ b, user }) => {
    limit('job' + user.id, 40, 86400_000); sweep();
    const e = get('SELECT * FROM estimates WHERE id=? AND user_id=?', Number(b.estimateId) || 0, user.id); if (!e) throw bad('Start again from the problem list.'); checkPlan(carFor(user.id, e.car_id));
    if (get("SELECT 1 FROM jobs WHERE estimate_id=? AND status NOT IN('cancelled','expired')", e.id)) throw bad('You already sent this request.', 409);
    const range = JSON.parse(e.ranges)[Number(b.range)]; if (!range) throw bad('Choose a price range.');
    let whenAt = null; if (b.whenAt) { whenAt = int(b.whenAt, 'Date and time', Date.now() + 1800_000, Date.now() + 60 * 86400_000); }
    return { id: createJob(user, e, { ...place(b, user.country), whenAt, range, mechanicId: b.mechanicId ? int(b.mechanicId, 'Mechanic', 1, 1e12) : null, fee: COUNTRIES[user.country].fee, fixed: !!problem(e.problem).fixed }) };
  }),
  'POST /api/act': need('any', ({ b, user }) => { act(user, Number(b.jobId) || 0, String(b.action), b); return {}; }),
  'POST /api/available': need('mechanic', ({ b, user }) => { if (get('SELECT status FROM mechanics WHERE user_id=?', user.id).status !== 'verified') throw bad('You can switch this on once you are verified.', 403); run('UPDATE mechanics SET available=? WHERE user_id=?', b.on ? 1 : 0, user.id); return {}; }),
  'POST /api/admin/mechanic': need('admin', ({ b }) => { if (!['pending', 'verified', 'suspended'].includes(b.status)) throw bad('Unknown status.');
    tx(() => { run("UPDATE mechanics SET status=?, available=CASE WHEN ?='verified' THEN available ELSE 0 END WHERE user_id=?", b.status, b.status, Number(b.id) || 0); if (b.status !== 'verified') run("UPDATE invites SET status='lost' WHERE mechanic_id=? AND status IN('new','offered')", Number(b.id) || 0); }); return {}; }),
  'POST /api/admin/org': need('admin', ({ b }) => addMonths(Number(b.id) || 0, int(b.months, 'Months', 1, 24))),
  'POST /api/admin/password': need('admin', async ({ b, user }) => { const u = get('SELECT * FROM users WHERE phone=?', normalPhone(b.phone, b.country)); if (!u) throw bad('No account has that number.', 404); const h = await hashPass(text(b.password, 'Password', 200, 8)); tx(() => { run('UPDATE users SET pass=? WHERE id=?', h, u.id); run('DELETE FROM sessions WHERE user_id=? AND user_id!=?', u.id, user.id); }); return {}; }),
};
function need(role, fn) { return c => { if (!c.user) throw bad('Sign in first.', 401); if (role !== 'any' && c.user.role !== role) throw bad('Not allowed.', 403); return fn(c); }; }

const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
const toCsv = L => '\ufeff' + L.map(r => r.map(csvCell).join(',')).join('\r\n');
function csv() {
  const L = [['job', 'date', 'country', 'area', 'car', 'year', 'problem', 'first_suggestion', 'suggested_by', 'range_low', 'range_high', 'agreed', 'actual_fault', 'parts', 'labour', 'final', 'status', 'workshop', 'rating']];
  for (const j of adminJobs()) L.push([j.id, new Date(j.created).toISOString(), j.country, j.area, j.car.brand + ' ' + j.car.model, j.car.year, problem(j.problem)?.name, j.causes[0]?.[0], j.source, j.low, j.high, j.agreed, j.fault, j.parts, j.labour, j.final, j.status, j.workshop, j.rating]);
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
  const send = (s, d, t = 'application/json') => { res.writeHead(s, { 'Content-Type': t + (t.startsWith('image/') && t !== 'image/svg+xml' ? '' : '; charset=utf-8') }); res.end(t === 'application/json' && !Buffer.isBuffer(d) ? JSON.stringify(d) : d); };
  try {
    const url = new URL(req.url, 'http://x').pathname, route = Object.hasOwn(R, `${req.method} ${url}`) && R[`${req.method} ${url}`];
    if (url.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store'); const user = currentUser(req);
      if (req.method === 'GET' && url === '/api/admin/jobs.csv') { if (user?.role !== 'admin') throw bad('Not allowed.', 403); res.setHeader('Content-Disposition', 'attachment; filename="garavo-jobs.csv"'); return send(200, csv(), 'text/csv'); }
      if (req.method === 'GET' && url === '/api/org/repairs.csv') { if (!user) throw bad('Sign in first.', 401); res.setHeader('Content-Disposition', 'attachment; filename="garavo-repairs.csv"'); return send(200, toCsv(repairs(user.id)), 'text/csv'); }
      if (req.method === 'GET' && url.startsWith('/api/photos/')) { const p = user && get('SELECT * FROM photos WHERE id=?', url.slice(12)); if (!p || !canSeePhoto(user, p.id)) throw bad('Not found.', 404); return send(200, await readFile(path.join(DATA_DIR, 'photos', p.id)), p.mime); }
      if (!route) throw bad('Not found.', 404);
      return send(200, await route({ req, res, user, b: req.method === 'POST' ? await body(req) : {} }));
    }
    if (req.method !== 'GET') throw bad('Not found.', 404);
    if (url === '/healthz') { get('SELECT 1'); return send(200, { ok: true }); }
    const f = path.join(PUB, PAGES[url] || path.normalize(url)); if (!f.startsWith(PUB + path.sep) || !TYPES[path.extname(f)]) throw bad('Not found.', 404);
    const file = await readFile(f).catch(() => { throw bad('Not found.', 404); }); res.setHeader('Cache-Control', /\.(jpg|webp)$/.test(f) ? 'public, max-age=604800' : 'no-cache'); send(200, file, TYPES[path.extname(f)]);
  } catch (e) { if (!e.public) console.error(e); if (!res.headersSent) send(e.public ? e.status : 500, { error: e.public ? e.message : 'Something went wrong. Try again.' }); }
});
if (process.env.ADMIN_PHONE && process.env.ADMIN_PASSWORD && !get("SELECT 1 FROM users WHERE role='admin'")) {
  const cc = process.env.ADMIN_COUNTRY || 'NG'; run("INSERT INTO users(role,name,phone,pass,country,created) VALUES('admin','Admin',?,?,?,?)", normalPhone(process.env.ADMIN_PHONE, cc), await hashPass(text(process.env.ADMIN_PASSWORD, 'ADMIN_PASSWORD', 200, 8)), cc, Date.now());
}
setInterval(sweep, 5000).unref();
const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`${APP_NAME} is running: http://localhost:${server.address().port}  (AI ${aiOn() ? 'on' : 'off, using question rules'})`));
for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
