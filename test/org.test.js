import test from 'node:test';
import assert from 'node:assert/strict';
import { stop } from './setup.js';
const { server } = await import('../server.js'), { run } = await import('../lib/db.js');
if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}/api/`;
const user = () => { let c = ''; const call = async (p, b, want = 200) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), cookie: c }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) c = s.split(';')[0]; const t = await r.text(); assert.equal(r.status, want, p + ': ' + t); try { return JSON.parse(t); } catch { return t; } }; return call; };
let n = 0; const join = async (x = {}) => { const u = user(); await u('register', { country: 'NG', name: 'Person ' + ++n, phone: '0100000020' + n, password: 'password-1', ...x }); return u; };
const boss = await join(), driver = await join(), stranger = await join(), driver2 = await join(), mech = await join({ role: 'mechanic' });
await mech('join/profile', { workshop: 'Shop', area: 'Yaba', years: 3 }); await mech('join/skills', { skills: [{ skill: 'General repairs', own: 2, years: 3 }] }); await mech('join/references', { refs: [{ name: 'One', phone: '01000000901' }, { name: 'Two', phone: '01000000902' }] }); await mech('join/submit', {});
const admin = user(); await admin('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' }); const mid = (await admin('state')).mechanics[0].id; await admin('admin/review', { id: mid, decision: 'verify', checks: { identity: true, workshop: true, references: true }, refScore: 4, skills: { 'General repairs': 4 } }); await mech('available', { on: true });
const car = { brand: 'Toyota', model: 'Hiace', type: 'v', year: 2015, colour: 'White', plate: 'P1' }, act = (u, jobId, action, x, w) => u('act', { jobId, action, ...x }, w);
let van, van2; const request = async (u, problem = 'brk', answers = ['Normal', 'No noise']) => { const e = await u('estimates', { problem, carId: van, answers }); return (await u('jobs', { estimateId: e.id, range: 0, area: 'Yaba' })).id; };
test('a company starts on a trial, and people join with its code', async () => {
  await boss('org', { name: 'Swift Delivery' }); await boss('org', { name: 'Two' }, 409); const o = (await boss('state')).org; assert.ok(o.trial && o.active);
  await driver('org/join', { code: 'WRONG' }, 404); for (const d of [driver, driver2]) await d('org/join', { code: o.code.toLowerCase() }); const d = (await driver('state')).org; assert.equal(d.role, 'driver'); assert.equal(d.code, undefined); assert.equal(d.members, undefined);
});
test('managers own the vehicles; drivers can use them; strangers cannot', async () => {
  await driver('cars', { ...car, company: true }, 403); van = (await boss('cars', { ...car, company: true })).id; van2 = (await boss('cars', { ...car, company: true })).id;
  assert.equal((await driver('state')).cars.length, 2); assert.equal((await boss('state')).org.monthly, 6000); await driver('cars/remove', { id: van }, 403); await stranger('estimates', { problem: 'oil', carId: van, answers: [] }, 400); assert.equal((await stranger('state')).cars.length, 0);
});
test('a driver requests, only a manager approves the price', async () => {
  const id = await request(driver); await act(mech, id, 'accept'); await act(driver2, id, 'cancel', {}, 404); await act(stranger, id, 'approve', {}, 404); assert.equal((await driver2('state')).jobs.length, 0); await act(driver, id, 'choose', { mechanicId: mid }); await act(mech, id, 'arrive'); await act(mech, id, 'quote', { fault: 'Pads', parts: 30000, labour: 10000 });
  for (const a of ['approve', 'refuse', 'another']) await act(driver, id, a, {}, 403); await act(boss, id, 'approve'); await act(mech, id, 'done');
  assert.equal((await boss('state')).org.spend[0].total, 40000); assert.match(await boss('org/repairs.csv'), /"Pads"/); await driver('org/repairs.csv', null, 403);
  const oil = await request(driver, 'oil', []); await act(mech, oil, 'accept'); await act(driver, oil, 'choose', { mechanicId: mid }, 403); await act(boss, oil, 'choose', { mechanicId: mid }); await act(boss, oil, 'cancel');
});
test('car details are checked, and only a manager edits company vehicles', async () => {
  const d = { id: van, year: 2016, colour: 'White', plate: 'P9', fuel: 'Diesel', gearbox: 'Manual', mileage: '120500' }; await driver('cars/details', d, 403); await stranger('cars/details', d, 400); await boss('cars/details', { ...d, fuel: 'Water' }, 400); await boss('cars/details', { ...d, mileage: -4 }, 400); await boss('cars/details', d);
  const c = (await driver('state')).cars.find(x => x.id === van); assert.deepEqual([c.year, c.fuel, c.gearbox, c.mileage], [2016, 'Diesel', 'Manual', 120500]); await boss('cars/details', { ...d, mileage: '', fuel: '' }); assert.equal((await boss('state')).cars.find(x => x.id === van).mileage, null);
});
test('photos of a car reach the company and invited mechanics only', async () => {
  const { id } = await boss('photos', { data: 'data:image/png;base64,iVBORw0KGgo=' }); await driver('cars/photo', { id: van, photo: id }, 403); await boss('cars/photo', { id: van2, photo: id });
  await driver('files/' + id); await stranger('files/' + id, null, 404); await mech('files/' + id, null, 404);
});
test('an ended plan stops new requests until the admin records a payment', async () => {
  const e = await boss('estimates', { problem: 'oil', carId: van, answers: [] }); await run('UPDATE orgs SET paid_until=1'); await boss('estimates', { problem: 'oil', carId: van, answers: [] }, 402); await boss('jobs', { estimateId: e.id, range: 0, area: 'Yaba' }, 402);
  const { id } = (await admin('state')).orgs[0]; await boss('admin/org', { id, months: 1 }, 403); await admin('admin/org', { id, months: 1 }); const o = (await boss('state')).org; assert.ok(o.active && !o.trial); await boss('jobs', { estimateId: e.id, range: 0, area: 'Yaba' });
});
test('removed people lose access and the join code changes', async () => {
  const o = (await boss('state')).org, find = n => o.members.find(m => m.name === n).id; await boss('org/leave', {}, 409); await driver('org/member', { id: find('Person 1'), role: 'remove' }, 403); await boss('org/member', { id: find('Person 1'), role: 'driver' }, 409); await boss('org/member', { id: find('Person 2'), role: 'remove' });
  const s = await driver('state'); assert.equal(s.org, null); assert.equal(s.cars.length, 0); assert.equal(s.jobs.length, 0); await driver('org/join', { code: o.code }, 404);
});
test.after(() => stop(server));
