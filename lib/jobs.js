import { add, all, get, ref, run, tx } from './db.js';
import { bad, km } from './util.js';
import { member } from './orgs.js';
import { mailInvites, NEWS, tell } from './mail.js';
import { jobFee, RADIUS_KM, FAR_KM, MAX_INVITES, REPLY_MS, REPLY_LATER_MS, OPEN_MS, NEEDS, PASS } from './config.js';

const log = (job, user, what) => run('INSERT INTO events(job_id,user_id,what,at) VALUES(?,?,?,?)', job, user, what, Date.now());
// What a car owner may see about a mechanic. Only skills we tested and qualifications we checked.
const CARD = `u.id,u.phone,m.workshop,m.area,m.years,m.level,m.score,m.available,
  (SELECT ROUND(AVG(rating),1) FROM jobs r WHERE r.mechanic_id=u.id AND rating IS NOT NULL) rating, (SELECT COUNT(*) FROM jobs r WHERE r.mechanic_id=u.id AND r.status IN('done','closed')) jobs`;
const card = m => ({ ...m, available: !!m.available });
async function withSkills(l) {
  if (!l.length) return l; const t = await all('SELECT user_id,skill,tested FROM skills WHERE user_id=ANY(?) AND tested>=? ORDER BY tested DESC,skill', l.map(m => m.id), PASS);
  return l.map(m => ({ ...m, skills: t.filter(s => s.user_id === m.id).map(s => [s.skill, s.tested]) }));
}
const suits = (m, problem) => !NEEDS[problem] || m.skills.some(s => s[0] === NEEDS[problem] || s[0] === 'General repairs');
/** Verified mechanics in reach who passed a test for this kind of problem, nearest first. */
export async function nearby(country, lat, lng, problem) {
  const l = (await all(`SELECT ${CARD},m.lat,m.lng FROM mechanics m JOIN users u ON u.id=m.user_id WHERE m.status='verified' AND u.country=?`, country))
    .map(({ lat: a, lng: b, ...m }) => ({ ...card(m), km: +km(lat, lng, a, b).toFixed(1) })).filter(m => m.km <= FAR_KM);
  const fit = (await withSkills(l)).filter(m => suits(m, problem)).sort((a, b) => a.km - b.km), close = fit.filter(m => m.km <= RADIUS_KM);
  return close.some(m => m.available) ? close : fit; // look further out only when nobody close is free
}
const TIME = j => Date.now() + (j.when_at ? REPLY_LATER_MS : REPLY_MS);
const invite = (job, m) => run("INSERT INTO invites(job_id,mechanic_id,status,price,km,expires) VALUES(?,?,'new',NULL,?,?)", job.id, m.id, m.km, TIME(job));
async function widen(job) { // ask available mechanics who have not been asked yet, nearest first
  const asked = await all('SELECT mechanic_id id,status FROM invites WHERE job_id=?', job.id), ids = new Set(asked.map(a => a.id));
  let room = MAX_INVITES - asked.filter(a => a.status === 'new' || a.status === 'offered').length, n = 0;
  if (room > 0) for (const m of await nearby(job.country, job.lat, job.lng, job.problem)) if (m.available && !ids.has(m.id) && room-- > 0) { await invite(job, m); n++; }
  return n;
}
const JOB = 'SELECT j.*,e.problem FROM jobs j JOIN estimates e ON e.id=j.estimate_id WHERE ';
export const createJob = (owner, est, { area, lat, lng, whenAt, range, mechanicId, fee, fixed }) => tx(async () => {
  await run('SELECT 1 FROM estimates WHERE id=? FOR UPDATE', est.id); // a double tap must not send two requests
  if (await get("SELECT 1 FROM jobs WHERE estimate_id=? AND status NOT IN('cancelled','expired')", est.id)) throw bad('You already sent this request.', 409);
  const now = Date.now(), id = await add(`INSERT INTO jobs(owner_id,estimate_id,country,area,lat,lng,when_at,direct,low,high,fixed,fee,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'asking',?,?)`,
    owner.id, est.id, owner.country, area, lat, lng, whenAt, mechanicId ? 1 : 0, range[0], range[1], fixed ? 1 : 0, fee, now, now);
  const job = await get(JOB + 'j.id=?', id);
  if (mechanicId) { const m = (await nearby(owner.country, lat, lng, est.problem)).find(x => x.id === mechanicId); if (!m || (!whenAt && !m.available)) throw bad('That mechanic is not available now. Choose another.', 409); await invite(job, m); }
  else if (!await widen(job)) throw bad('No available mechanic within ' + FAR_KM + ' km does this work yet. Try another area, or book a mechanic for later.', 409);
  await log(id, owner.id, 'requested'); return id;
});
/** Brings one waiting job up to date: late replies end, direct requests pass on, unanswered jobs close. The job must be locked. */
async function settle(j) {
  const now = Date.now(); if (j?.status !== 'asking') return;
  await run("UPDATE invites SET status='late' WHERE job_id=? AND status='new' AND expires<?", j.id, now);
  if (now > (j.when_at || j.updated + OPEN_MS)) { await set(j, 'expired'); await close(j); await log(j.id, null, 'expired'); return; }
  if (j.direct && !await get("SELECT 1 FROM invites WHERE job_id=? AND status IN('new','offered')", j.id)) { await run('UPDATE jobs SET direct=0 WHERE id=?', j.id); j.direct = 0; }
  if (!j.direct) await widen(j);
}
let sweeping;
/** Runs settle on every waiting job. Jobs someone is acting on right now are skipped until the next round. */
export const sweep = () => sweeping ??= (async () => {
  for (const { id } of await all("SELECT id FROM jobs WHERE status='asking'")) await tx(async () => settle(await get(JOB + "j.id=? AND j.status='asking' FOR UPDATE OF j SKIP LOCKED", id)));
  await mailInvites();
})().finally(() => { sweeping = null; });
const set = (j, status, extra = {}) => { const k = Object.keys(extra); return run(`UPDATE jobs SET status=?,updated=?${k.map(x => `,${x}=?`).join('')} WHERE id=?`, status, Date.now(), ...k.map(x => extra[x]), j.id); };
const close = j => run("UPDATE invites SET status='lost' WHERE job_id=? AND status IN('new','offered')", j.id);
const need = (j, ...s) => { if (!s.includes(j.status)) throw bad('This job has moved on. The screen now shows the latest step.', 409); };
const reopen = async (j, extra) => { await set(j, 'asking', { mechanic_id: null, agreed: null, fault: null, parts: null, labour: null, direct: 0, ...extra }); await widen({ ...j, direct: 0 }); };

const OWNER = {
  async choose(j, b) { need(j, 'asking'); const i = await get("SELECT * FROM invites WHERE job_id=? AND mechanic_id=? AND status='offered'", j.id, ref(b.mechanicId)); if (!i) throw bad('That offer is no longer open.', 409);
    await run("UPDATE invites SET status='won' WHERE job_id=? AND mechanic_id=?", j.id, i.mechanic_id); await close(j); await set(j, 'booked', { mechanic_id: i.mechanic_id, agreed: i.price }); },
  async retry(j) { need(j, 'asking'); await run("UPDATE invites SET status='new',mailed=0,expires=? WHERE job_id=? AND status='late' AND mechanic_id IN (SELECT user_id FROM mechanics WHERE available=1 AND status='verified')", TIME(j), j.id); await widen(j); await set(j, 'asking', { direct: 0 }); },
  async cancel(j) { need(j, 'asking', 'booked'); await close(j); await set(j, 'cancelled'); },
  async approve(j) { need(j, 'quoted'); await set(j, 'approved', { final: j.parts + j.labour }); },
  async refuse(j) { need(j, 'arrived', 'quoted'); await set(j, 'refused', { fees_owed: j.fees_owed + j.fee }); },
  async another(j) { need(j, 'quoted'); await run("UPDATE invites SET status='lost' WHERE job_id=? AND mechanic_id=?", j.id, j.mechanic_id); await reopen(j, { fees_owed: j.fees_owed + j.fee, ...(j.when_at && j.when_at < Date.now() ? { when_at: null } : {}) }); },
  async rate(j, b) { need(j, 'done'); const r = Number(b.rating); if (![1, 2, 3, 4, 5].includes(r)) throw bad('Choose 1 to 5 stars.'); await set(j, 'closed', { rating: r, comment: String(b.comment || '').trim().slice(0, 500) || null }); },
};
const price = (v, label) => { const n = Number(v); if (v === '' || v == null || !Number.isInteger(n) || n < 0 || n > 1e9) throw bad(`Enter the ${label} as a whole number.`); return n; };
const MECH = {
  async arrive(j) { need(j, 'booked'); await set(j, j.fixed ? 'approved' : 'arrived', j.fixed ? { final: j.agreed } : {}); },
  async release(j) { need(j, 'booked'); await run("UPDATE invites SET status='declined' WHERE job_id=? AND mechanic_id=?", j.id, j.mechanic_id); await reopen(j, {}); },
  async quote(j, b) { need(j, 'arrived'); const parts = price(b.parts, 'parts price'), labour = price(b.labour, 'labour price'); if (!(parts + labour)) throw bad('Enter a price above zero.');
    const fault = String(b.fault || '').trim().slice(0, 120); if (!fault) throw bad('Say what the fault is.'); await set(j, 'quoted', { parts, labour, fault }); },
  async done(j, b) { // a fixed price is one figure until now, so the mechanic says how much of it was parts
    need(j, 'approved'); let { parts, labour } = j; if (j.fixed) { parts = price(b.parts === '' || b.parts == null ? 0 : b.parts, 'parts cost'); if (parts > j.final) throw bad('Parts cannot cost more than the full price.'); labour = j.final - parts; }
    await set(j, 'done', { parts, labour, commission: jobFee(parts, labour) }); },
};
const INVITED = {
  accept: (j, i) => { if (!j.high) throw bad('Enter your price.'); return offer(j, i, j.high); }, counter: (j, i, b) => { const p = price(b.price, 'price'); if (!p) throw bad('Enter a price above zero.'); return offer(j, i, p); },
  decline: (j, i) => run("UPDATE invites SET status='declined' WHERE job_id=? AND mechanic_id=?", j.id, i.mechanic_id),
};
const offer = (j, i, p) => run("UPDATE invites SET status='offered',price=? WHERE job_id=? AND mechanic_id=?", p, j.id, i.mechanic_id);

const MONEY = new Set(['approve', 'refuse', 'another']); // on a company vehicle, only a manager may do these
export async function act(user, jobId, action, body) {
  let news; await tx(async () => {
    const j = await get(JOB + 'j.id=? FOR UPDATE OF j', jobId), pick = t => Object.hasOwn(t, action) && t[action];
    if (j && user.role === 'owner' && pick(OWNER)) {
      const org = (await get('SELECT c.org_id FROM estimates e JOIN cars c ON c.id=e.car_id WHERE e.id=?', j.estimate_id)).org_id, m = org && await member(user.id);
      if (org ? m?.org_id !== org || (m.role !== 'manager' && j.owner_id !== user.id) : j.owner_id !== user.id) throw bad('Not found.', 404);
      if (org && m.role !== 'manager' && (MONEY.has(action) || (action === 'choose' && j.fixed))) throw bad('Your manager has to decide this.', 403);
      await OWNER[action](j, body); const id = action === 'choose' ? ref(body.mechanicId) : j.mechanic_id; if (id && Object.hasOwn(NEWS, action)) news = [id, ...NEWS[action]];
    }
    else if (j && user.role === 'mechanic' && j.mechanic_id === user.id && pick(MECH)) await MECH[action](j, body);
    else if (j && user.role === 'mechanic' && pick(INVITED)) {
      const i = await get('SELECT * FROM invites WHERE job_id=? AND mechanic_id=?', j.id, user.id); if (!i) throw bad('Not found.', 404);
      if (i.status !== 'new' || i.expires < Date.now() || j.status !== 'asking') throw bad('This request has closed.', 409);
      if ((await get('SELECT status FROM mechanics WHERE user_id=?', user.id)).status !== 'verified') throw bad('Your account is not verified.', 403);
      await INVITED[action](j, i, body);
    } else throw bad('Not found.', 404);
    await log(j.id, user.id, action); await settle(await get(JOB + 'j.id=?', j.id));
  });
  if (news) tell(news[0], news[1], [news[2]]); // after the change is saved, and without making the owner wait
}
const BASE = `SELECT j.*,e.problem,e.answers,e.details,e.guess,e.started,e.drives,e.photo,e.causes,e.stop,e.note,e.source,c.brand,c.model,c.type,c.year,c.colour,c.plate,c.vin,c.fuel,c.gearbox,c.mileage,c.org_id,c.photo car_photo,o.name owner,o.phone owner_phone FROM jobs j JOIN estimates e ON e.id=j.estimate_id JOIN cars c ON c.id=e.car_id JOIN users o ON o.id=j.owner_id`;
function view(r, role) {
  const { owner_id, estimate_id, plate, vin, colour, brand, model, type, year, owner, owner_phone, lat, lng, comment, org_id, car_photo, fuel, gearbox, mileage, commission, ...j } = r;
  const mine = role !== 'invited';
  return { ...j, answers: JSON.parse(j.answers), causes: JSON.parse(j.causes), direct: !!j.direct, fixed: !!j.fixed, comment, company: !!org_id, car: { brand, model, type, year, colour, fuel, gearbox, mileage, photo: car_photo, ...(mine ? { plate, vin } : {}) },
    owner: owner.split(' ')[0], ...(mine ? { owner_phone, lat, lng } : {}), ...(role === 'mechanic' || role === 'admin' ? { commission } : {}) };
}
export async function ownerJobs(id) {
  const m = await member(id), rows = await all(BASE + ' WHERE (c.org_id IS NULL AND j.owner_id=?1) OR (c.org_id=?2 AND (?3=1 OR j.owner_id=?1)) ORDER BY j.id DESC LIMIT 200', id, m?.org_id ?? 0, m?.role === 'manager' ? 1 : 0), open = rows.filter(r => r.status === 'asking').map(r => r.id);
  const invites = open.length ? await all("SELECT job_id,mechanic_id,status,price,km FROM invites WHERE job_id=ANY(?) AND status IN('new','offered') ORDER BY price,km", open) : [];
  const ids = [...new Set([...rows.map(r => r.mechanic_id), ...invites.map(i => i.mechanic_id)].filter(Boolean))], who = new Map((ids.length ? await withSkills((await all(`SELECT ${CARD} FROM mechanics m JOIN users u ON u.id=m.user_id WHERE u.id=ANY(?)`, ids)).map(card)) : []).map(x => [x.id, x]));
  return rows.map(r => { const v = view(r, 'owner'); v.mine = r.owner_id === id;
    if (v.mechanic_id) v.mechanic = who.get(v.mechanic_id);
    if (v.status === 'asking') { const l = invites.filter(i => i.job_id === v.id); v.waiting = l.filter(i => i.status === 'new').length;
      v.offers = l.filter(i => i.status === 'offered').map(i => { const { phone, ...c } = who.get(i.mechanic_id); return { ...c, price: i.price, km: i.km }; }); }
    return v; });
}
export const mechInvites = async id => (await all(BASE.replace('SELECT ', 'SELECT i.status istatus,i.price iprice,i.km,i.expires,') + " JOIN invites i ON i.job_id=j.id WHERE i.mechanic_id=? AND i.status IN('new','offered') AND j.status='asking' ORDER BY i.expires", id)).map(r => view(r, 'invited'));
export const mechJobs = async id => (await all(BASE + " WHERE j.mechanic_id=? AND j.status!='cancelled' ORDER BY j.id DESC LIMIT 60", id)).map(r => view(r, 'mechanic'));
export const adminJobs = async (max = 5000) => (await all(BASE.replace('SELECT ', 'SELECT m.workshop,') + ' LEFT JOIN mechanics m ON m.user_id=j.mechanic_id ORDER BY j.id DESC LIMIT ?', max)).map(r => ({ ...view(r, 'admin') }));
/** Certificates: the mechanic and admins only. Photos: the owner, their company, and mechanics asked about that car. */
export async function canSeeFile(user, f) {
  if (user.role === 'admin' || f.user_id === user.id) return true; if (f.kind !== 'photo') return false;
  const m = await member(user.id);
  if (m && await get(`SELECT 1 FROM cars c LEFT JOIN estimates e ON e.car_id=c.id AND e.photo=?1 WHERE c.org_id=?2 AND (c.photo=?1 OR (e.id IS NOT NULL AND (?3='manager' OR e.user_id=?4)))`, f.id, m.org_id, m.role, user.id)) return true;
  return !!await get(`SELECT 1 FROM estimates e JOIN cars c ON c.id=e.car_id JOIN jobs j ON j.estimate_id=e.id LEFT JOIN invites i ON i.job_id=j.id AND i.mechanic_id=?1
    WHERE (e.photo=?2 OR c.photo=?2) AND (j.mechanic_id=?1 OR (j.status='asking' AND i.status IN('new','offered')))`, user.id, f.id);
}
/** A verified mechanic's public page, for signed-in car owners. */
export async function profile(id) {
  const [m] = await withSkills((await all(`SELECT ${CARD},m.about,m.brands FROM mechanics m JOIN users u ON u.id=m.user_id WHERE m.status='verified' AND u.id=?`, id)).map(card)); if (!m) throw bad('That mechanic is not available any more.', 404);
  return { ...m, brands: JSON.parse(m.brands), quals: await all('SELECT kind,title,school,year FROM qualifications WHERE user_id=? AND checked=1 ORDER BY year DESC', id),
    comments: await all("SELECT rating,comment,updated FROM jobs WHERE mechanic_id=? AND rating IS NOT NULL AND comment IS NOT NULL ORDER BY id DESC LIMIT 5", id) };
}
