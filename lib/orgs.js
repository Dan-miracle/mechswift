// Company accounts: one company, many people and shared vehicles, one monthly plan.
import { randomInt } from 'node:crypto';
import { add, all, get, ref, run, tx } from './db.js';
import { bad } from './util.js';
import { COUNTRIES, TRIAL_DAYS, problem } from './config.js';

const ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', code = () => Array.from({ length: 10 }, () => ABC[randomInt(ABC.length)]).join('');
export const member = id => get('SELECT * FROM members WHERE user_id=?', id);
const manager = async id => { const m = await member(id); if (m?.role !== 'manager') throw bad('Only a manager can do this.', 403); return m; };
export async function carFor(userId, carId, change = false) {
  const c = await get('SELECT * FROM cars WHERE id=? AND removed=0', ref(carId)), m = c?.org_id && await member(userId);
  if (!c || (c.org_id ? m?.org_id !== c.org_id : c.user_id !== userId)) throw bad('Choose a car.');
  if (c.org_id && change && m.role !== 'manager') throw bad('Only a manager can change company vehicles.', 403);
  return c;
}
export async function checkPlan(car) { if (car.org_id && (await get('SELECT paid_until FROM orgs WHERE id=?', car.org_id)).paid_until < Date.now()) throw bad('Your company plan has ended. Renew it to request new repairs.', 402); }
export async function createOrg(user, name) {
  if (await member(user.id)) throw bad('You already belong to a company.', 409);
  return tx(async () => { const id = await add('INSERT INTO orgs(name,country,code,paid_until,created) VALUES(?,?,?,?,?)', name, user.country, code(), Date.now() + TRIAL_DAYS * 86400_000, Date.now()); await run("INSERT INTO members VALUES(?,?,'manager')", user.id, id); return { id }; });
}
export async function joinOrg(user, raw) {
  if (await member(user.id)) throw bad('You already belong to a company.', 409);
  const o = await get('SELECT * FROM orgs WHERE code=?', String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')); if (!o) throw bad('That code does not match a company.', 404);
  if (o.country !== user.country) throw bad('That company is in another country.', 409);
  await run("INSERT INTO members VALUES(?,?,'driver')", user.id, o.id); return { id: o.id };
}
// Locks the company first, so two managers cannot step down at the same moment.
const lastManager = async m => { await run('SELECT 1 FROM orgs WHERE id=? FOR UPDATE', m.org_id); return m.role === 'manager' && (await get("SELECT COUNT(*) n FROM members WHERE org_id=? AND role='manager'", m.org_id)).n === 1; };
export const leaveOrg = id => tx(async () => { const m = await member(id); if (!m) throw bad('You are not in a company.', 404); if (await lastManager(m)) throw bad('Make someone else a manager before you leave.', 409); await run('DELETE FROM members WHERE user_id=?', id); return {}; });
export const setMember = (me, id, role) => tx(async () => {
  const o = await manager(me), m = await member(id); if (!m || m.org_id !== o.org_id) throw bad('Not found.', 404);
  if (!['manager', 'driver', 'remove'].includes(role)) throw bad('Unknown role.');
  if (role !== 'manager' && await lastManager(m)) throw bad('A company needs at least one manager.', 409);
  if (role === 'remove') { await run('DELETE FROM members WHERE user_id=?', id); await run('UPDATE orgs SET code=? WHERE id=?', code(), o.org_id); } else await run('UPDATE members SET role=? WHERE user_id=?', role, id);
  return {};
});
export const newCode = async me => { await run('UPDATE orgs SET code=? WHERE id=?', code(), (await manager(me)).org_id); return {}; };
const vehicles = async id => (await get('SELECT COUNT(*) n FROM cars WHERE org_id=? AND removed=0', id)).n;
const bill = async (o, n) => (n ??= await vehicles(o.id), { until: o.paid_until, trial: !!o.trial, active: o.paid_until > Date.now(), vehicles: n, monthly: COUNTRIES[o.country].plan == null ? null : n * COUNTRIES[o.country].plan });
export async function orgState(userId) {
  const m = await member(userId); if (!m) return null;
  const o = await get('SELECT * FROM orgs WHERE id=?', m.org_id), base = { name: o.name, role: m.role, active: o.paid_until > Date.now() };
  if (m.role !== 'manager') return base;
  return { ...base, ...await bill(o), code: o.code, members: await all('SELECT u.id,u.name,u.phone,m.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.org_id=? ORDER BY m.role DESC,u.name', o.id),
    spend: await all(`SELECT c.id,c.brand,c.model,c.year,c.plate,COUNT(j.id) repairs,COALESCE(SUM(j.final),0) total FROM cars c LEFT JOIN estimates e ON e.car_id=c.id LEFT JOIN jobs j ON j.estimate_id=e.id AND j.status IN('done','closed') WHERE c.org_id=? AND (c.removed=0 OR j.id IS NOT NULL) GROUP BY c.id ORDER BY total DESC`, o.id) };
}
export const adminOrgs = async () => Promise.all((await all('SELECT o.*,(SELECT COUNT(*) FROM members m WHERE m.org_id=o.id) people,(SELECT COUNT(*) FROM cars c WHERE c.org_id=o.id AND c.removed=0) n FROM orgs o ORDER BY id DESC')).map(async o => ({ id: o.id, name: o.name, country: o.country, people: o.people, ...await bill(o, o.n) })));
export const addMonths = (id, n) => tx(async () => { const o = await get('SELECT * FROM orgs WHERE id=? FOR UPDATE', id); if (!o) throw bad('Not found.', 404); const d = new Date(Math.max(o.paid_until, Date.now())), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); await run('UPDATE orgs SET paid_until=?,trial=0 WHERE id=?', d.getTime(), id); return {}; });
export async function repairs(userId) {
  const o = await manager(userId);
  return [['job', 'date', 'vehicle', 'year', 'plate', 'problem', 'fault', 'parts', 'labour', 'final', 'callout_owed', 'status', 'requested_by', 'workshop'],
    ...(await all(`SELECT j.*,e.problem,c.brand,c.model,c.year,c.plate,u.name,m.workshop FROM jobs j JOIN estimates e ON e.id=j.estimate_id JOIN cars c ON c.id=e.car_id JOIN users u ON u.id=j.owner_id LEFT JOIN mechanics m ON m.user_id=j.mechanic_id WHERE c.org_id=? ORDER BY j.id`, o.org_id))
      .map(j => [j.id, new Date(j.created).toISOString(), `${j.brand} ${j.model}`, j.year, j.plate, problem(j.problem)?.name, j.fault, j.parts, j.labour, j.final, j.fees_owed, j.status, j.name, j.workshop])];
}
