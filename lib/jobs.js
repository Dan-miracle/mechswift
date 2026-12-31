import { all, get, run, tx } from './db.js';
import { bad, km } from './util.js';
import { member } from './orgs.js';
import { RADIUS_KM, MAX_INVITES, REPLY_MS, REPLY_LATER_MS, OPEN_MS } from './config.js';

export const log = (job, user, what) => run('INSERT INTO events(job_id,user_id,what,at) VALUES(?,?,?,?)', job, user, what, Date.now());
const RATE = `(SELECT ROUND(AVG(rating),1) FROM jobs j WHERE j.mechanic_id=u.id AND rating IS NOT NULL) rating, (SELECT COUNT(*) FROM jobs j WHERE j.mechanic_id=u.id AND j.status IN('done','closed')) jobs`;
export const nearby = (country, lat, lng) => all(`SELECT u.id,u.phone,m.workshop,m.area,m.lat,m.lng,m.skills,m.years,m.available,${RATE} FROM mechanics m JOIN users u ON u.id=m.user_id WHERE m.status='verified' AND u.country=?`, country)
  .map(m => ({ ...m, skills: JSON.parse(m.skills), available: !!m.available, km: +km(lat, lng, m.lat, m.lng).toFixed(1) }))
  .filter(m => m.km <= RADIUS_KM).sort((a, b) => a.km - b.km).map(({ lat, lng, ...m }) => m);

const invite = (job, m) => run("INSERT INTO invites VALUES(?,?,'new',NULL,?,?)", job.id, m.id, m.km, Date.now() + (job.when_at ? REPLY_LATER_MS : REPLY_MS));
function widen(job) { // ask available mechanics who have not been asked yet, nearest first
  const asked = all('SELECT mechanic_id id,status FROM invites WHERE job_id=?', job.id), ids = new Set(asked.map(a => a.id));
  let room = MAX_INVITES - asked.filter(a => a.status === 'new' || a.status === 'offered').length, n = 0;
  if (room > 0) for (const m of nearby(job.country, job.lat, job.lng)) if (m.available && !ids.has(m.id) && room-- > 0) { invite(job, m); n++; }
  return n;
}
export function createJob(owner, est, { area, lat, lng, whenAt, range, mechanicId, fee, fixed }) {
  return tx(() => {
    const now = Date.now(), id = Number(run(`INSERT INTO jobs(owner_id,estimate_id,country,area,lat,lng,when_at,direct,low,high,fixed,fee,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'asking',?,?)`,
      owner.id, est.id, owner.country, area, lat, lng, whenAt, mechanicId ? 1 : 0, range[0], range[1], fixed ? 1 : 0, fee, now, now).lastInsertRowid);
    const job = get('SELECT * FROM jobs WHERE id=?', id);
    if (mechanicId) { const m = nearby(owner.country, lat, lng).find(x => x.id === mechanicId); if (!m || (!whenAt && !m.available)) throw bad('That mechanic is not available now. Choose another.', 409); invite(job, m); }
    else if (!widen(job)) throw bad('No available mechanic within ' + RADIUS_KM + ' km yet. Try another area, or book a mechanic for later.', 409);
    log(id, owner.id, 'requested'); return id;
  });
}
export function sweep() { // expire late replies and pass direct requests on to others
  const now = Date.now();
  tx(() => {
    run("UPDATE invites SET status='late' WHERE status='new' AND expires<?", now);
    for (const j of all("SELECT * FROM jobs WHERE status='asking'")) {
      if (now > (j.when_at || j.updated + OPEN_MS)) { set(j, 'expired'); close(j); log(j.id, null, 'expired'); continue; }
      if (j.direct && !get("SELECT 1 FROM invites WHERE job_id=? AND status IN('new','offered')", j.id)) { run('UPDATE jobs SET direct=0 WHERE id=?', j.id); j.direct = 0; }
      if (!j.direct) widen(j);
    }
  });
}
const set = (j, status, extra = {}) => { const k = Object.keys(extra); run(`UPDATE jobs SET status=?,updated=?${k.map(x => `,${x}=?`).join('')} WHERE id=?`, status, Date.now(), ...k.map(x => extra[x]), j.id); };
const close = j => run("UPDATE invites SET status='lost' WHERE job_id=? AND status IN('new','offered')", j.id);
const need = (j, ...s) => { if (!s.includes(j.status)) throw bad('This job has moved on. The screen now shows the latest step.', 409); };
const reopen = (j, extra) => { set(j, 'asking', { mechanic_id: null, agreed: null, fault: null, parts: null, labour: null, direct: 0, ...extra }); widen({ ...j, direct: 0 }); };

const OWNER = {
  choose(j, b) { need(j, 'asking'); const i = get("SELECT * FROM invites WHERE job_id=? AND mechanic_id=? AND status='offered'", j.id, Number(b.mechanicId)); if (!i) throw bad('That offer is no longer open.', 409);
    run("UPDATE invites SET status='won' WHERE job_id=? AND mechanic_id=?", j.id, i.mechanic_id); close(j); set(j, 'booked', { mechanic_id: i.mechanic_id, agreed: i.price }); },
  retry(j) { need(j, 'asking'); run("UPDATE invites SET status='new',expires=? WHERE job_id=? AND status='late' AND mechanic_id IN (SELECT user_id FROM mechanics WHERE available=1 AND status='verified')", Date.now() + (j.when_at ? REPLY_LATER_MS : REPLY_MS), j.id); widen(j); set(j, 'asking', { direct: 0 }); },
  cancel(j) { need(j, 'asking', 'booked'); close(j); set(j, 'cancelled'); },
  approve(j) { need(j, 'quoted'); set(j, 'approved', { final: j.parts + j.labour }); },
  refuse(j) { need(j, 'arrived', 'quoted'); set(j, 'refused', { fees_owed: j.fees_owed + j.fee }); },
  another(j) { need(j, 'quoted'); run("UPDATE invites SET status='lost' WHERE job_id=? AND mechanic_id=?", j.id, j.mechanic_id); reopen(j, { fees_owed: j.fees_owed + j.fee, ...(j.when_at && j.when_at < Date.now() ? { when_at: null } : {}) }); },
  rate(j, b) { need(j, 'done'); const r = Number(b.rating); if (![1, 2, 3, 4, 5].includes(r)) throw bad('Choose 1 to 5 stars.'); set(j, 'closed', { rating: r, comment: String(b.comment || '').trim().slice(0, 500) || null }); },
};
const price = (v, label) => { const n = Number(v); if (v === '' || v == null || !Number.isInteger(n) || n < 0 || n > 1e9) throw bad(`Enter the ${label} as a whole number.`); return n; };
const MECH = {
  arrive(j) { need(j, 'booked'); set(j, j.fixed ? 'approved' : 'arrived', j.fixed ? { final: j.agreed } : {}); },
  release(j) { need(j, 'booked'); run("UPDATE invites SET status='declined' WHERE job_id=? AND mechanic_id=?", j.id, j.mechanic_id); reopen(j, {}); },
  quote(j, b) { need(j, 'arrived'); const parts = price(b.parts, 'parts price'), labour = price(b.labour, 'labour price'); if (!(parts + labour)) throw bad('Enter a price above zero.');
    const fault = String(b.fault || '').trim().slice(0, 120); if (!fault) throw bad('Say what the fault is.'); set(j, 'quoted', { parts, labour, fault }); },
  done(j) { need(j, 'approved'); set(j, 'done'); },
};
const INVITED = {
  accept: (j, i) => offer(j, i, j.high), counter: (j, i, b) => { const p = price(b.price, 'price'); if (!p) throw bad('Enter a price above zero.'); offer(j, i, p); },
  decline: (j, i) => run("UPDATE invites SET status='declined' WHERE job_id=? AND mechanic_id=?", j.id, i.mechanic_id),
};
const offer = (j, i, p) => run("UPDATE invites SET status='offered',price=? WHERE job_id=? AND mechanic_id=?", p, j.id, i.mechanic_id);

const MONEY = new Set(['approve', 'refuse', 'another']); // on a company vehicle, only a manager may do these
export function act(user, jobId, action, body) {
  sweep();
  tx(() => {
    const j = get('SELECT * FROM jobs WHERE id=?', jobId), pick = t => Object.hasOwn(t, action) && t[action];
    if (j && user.role === 'owner' && pick(OWNER)) {
      const org = get('SELECT c.org_id FROM estimates e JOIN cars c ON c.id=e.car_id WHERE e.id=?', j.estimate_id).org_id, m = org && member(user.id);
      if (org ? m?.org_id !== org || (m.role !== 'manager' && j.owner_id !== user.id) : j.owner_id !== user.id) throw bad('Not found.', 404);
      if (org && m.role !== 'manager' && (MONEY.has(action) || (action === 'choose' && j.fixed))) throw bad('Your manager has to decide this.', 403);
      OWNER[action](j, body);
    }
    else if (j && user.role === 'mechanic' && j.mechanic_id === user.id && pick(MECH)) MECH[action](j, body);
    else if (j && user.role === 'mechanic' && pick(INVITED)) {
      const i = get('SELECT * FROM invites WHERE job_id=? AND mechanic_id=?', j.id, user.id); if (!i) throw bad('Not found.', 404);
      if (i.status !== 'new' || j.status !== 'asking') throw bad('This request has closed.', 409);
      if (get('SELECT status FROM mechanics WHERE user_id=?', user.id).status !== 'verified') throw bad('Your account is not verified.', 403);
      INVITED[action](j, i, body);
    } else throw bad('Not found.', 404);
    log(j.id, user.id, action);
  });
}
const BASE = `SELECT j.*,e.problem,e.answers,e.details,e.photo,e.causes,e.stop,e.note,e.source,c.brand,c.model,c.type,c.year,c.colour,c.plate,c.vin,c.fuel,c.gearbox,c.mileage,c.org_id,c.photo car_photo,o.name owner,o.phone owner_phone FROM jobs j JOIN estimates e ON e.id=j.estimate_id JOIN cars c ON c.id=e.car_id JOIN users o ON o.id=j.owner_id`;
function view(r, role) {
  const { owner_id, estimate_id, plate, vin, colour, brand, model, type, year, owner, owner_phone, lat, lng, comment, org_id, car_photo, fuel, gearbox, mileage, ...j } = r;
  const mine = role !== 'invited';
  return { ...j, answers: JSON.parse(j.answers), causes: JSON.parse(j.causes), direct: !!j.direct, fixed: !!j.fixed, comment, company: !!org_id, car: { brand, model, type, year, colour, fuel, gearbox, mileage, photo: car_photo, ...(mine ? { plate, vin } : {}) },
    owner: owner.split(' ')[0], ...(mine ? { owner_phone, lat, lng } : {}) };
}
export function ownerJobs(id) {
  const m = member(id);
  return all(BASE + ' WHERE (c.org_id IS NULL AND j.owner_id=?1) OR (c.org_id=?2 AND (?3=1 OR j.owner_id=?1)) ORDER BY j.id DESC LIMIT 200', id, m?.org_id ?? 0, m?.role === 'manager' ? 1 : 0).map(r => { const v = view(r, 'owner'); v.mine = r.owner_id === id;
    if (v.mechanic_id) v.mechanic = get(`SELECT u.id,u.phone,m.workshop,m.area,${RATE} FROM users u JOIN mechanics m ON m.user_id=u.id WHERE u.id=?`, v.mechanic_id);
    if (v.status === 'asking') { v.offers = all(`SELECT i.price,i.km,u.id,m.workshop,m.area,${RATE} FROM invites i JOIN users u ON u.id=i.mechanic_id JOIN mechanics m ON m.user_id=u.id WHERE i.job_id=? AND i.status='offered' ORDER BY i.price,i.km`, v.id);
      v.waiting = get("SELECT COUNT(*) n FROM invites WHERE job_id=? AND status='new'", v.id).n; }
    return v; });
}
export const mechInvites = id => all(BASE.replace('SELECT ', 'SELECT i.status istatus,i.price iprice,i.km,i.expires,') + " JOIN invites i ON i.job_id=j.id WHERE i.mechanic_id=? AND i.status IN('new','offered') AND j.status='asking' ORDER BY i.expires", id).map(r => view(r, 'invited'));
export const mechJobs = id => all(BASE + " WHERE j.mechanic_id=? AND j.status!='cancelled' ORDER BY j.id DESC LIMIT 60", id).map(r => view(r, 'mechanic'));
export const adminJobs = () => all(BASE.replace('SELECT ', 'SELECT m.workshop,') + ' LEFT JOIN mechanics m ON m.user_id=j.mechanic_id ORDER BY j.id DESC LIMIT 2000').map(r => ({ ...view(r, 'admin') }));
export function canSeePhoto(user, id) {
  if (user.role === 'admin' || get('SELECT 1 FROM photos WHERE id=? AND user_id=?', id, user.id)) return true;
  const m = member(user.id);
  if (m && get(`SELECT 1 FROM cars c LEFT JOIN estimates e ON e.car_id=c.id AND e.photo=?1 WHERE c.org_id=?2 AND (c.photo=?1 OR (e.id IS NOT NULL AND (?3='manager' OR e.user_id=?4)))`, id, m.org_id, m.role, user.id)) return true;
  return !!get(`SELECT 1 FROM estimates e JOIN cars c ON c.id=e.car_id JOIN jobs j ON j.estimate_id=e.id LEFT JOIN invites i ON i.job_id=j.id AND i.mechanic_id=?1
    WHERE (e.photo=?2 OR c.photo=?2) AND (j.mechanic_id=?1 OR (j.status='asking' AND i.status IN('new','offered')))`, user.id, id);
}
