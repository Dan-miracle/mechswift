import test from 'node:test';
import assert from 'node:assert/strict';
import { stop } from './setup.js';
import { km } from '../lib/util.js';
const { server } = await import('../server.js'), { COUNTRIES } = await import('../lib/config.js'), { normalPhone } = await import('../lib/auth.js');
if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}/api/`;
const user = () => { let cookie = ''; return async (p, b, want = 200) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: b && JSON.stringify(b) }); cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; const t = await r.json(); assert.equal(r.status, want, p + ': ' + t.error); return t; }; };

test('every country is offered with a name, phone code and currency, in order', async () => {
  const { countries } = await user()('config'), l = Object.values(countries); assert.ok(l.length >= 240);
  for (const c of l) assert.ok(c.name && /^\d{1,3}$/.test(c.dial) && c.symbol, JSON.stringify(c));
  const names = l.map(c => c.name); assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en')));
  assert.equal(COUNTRIES.NG.symbol, '₦'); assert.equal(COUNTRIES.NG.plan, 3000); assert.equal(COUNTRIES.GB.symbol, '£');
});
test('one phone number is the same account however it is typed', () => {
  for (const [cc, want, ...ways] of [['NG', '+2348012345678', '08012345678', '8012345678', '2348012345678', '+234 801 234 5678', '00234 8012345678'],
    ['GB', '+447400123456', '07400 123456', '447400123456'], ['US', '+12015550123', '(201) 555-0123', '1 201 555 0123'], ['IT', '+390612345678', '06 1234 5678', '+39 06 1234 5678'],
    ['CI', '+2250123456789', '01 23 45 67 89', '2250123456789'], ['BR', '+5555912345678', '55 91234 5678', '+55 55 91234 5678'], ['RU', '+79123456789', '8 912 345-67-89'], ['HU', '+36201234567', '06 20 123 4567'], ['SG', '+6581234567', '8123 4567']])
    for (const w of ways) assert.equal(normalPhone(w, cc), want, `${cc} ${w}`);
  assert.throws(() => normalPhone('0801234', 'NG'), /Check the phone number/); assert.throws(() => normalPhone('08012345678', 'XX'), /Choose your country/); assert.throws(() => normalPhone('08012345678', 'constructor'), /Choose your country/);
});
test('every country has places to choose, and prices in its own money where we have a guide', async () => {
  const { PROBLEMS, money } = await import('../lib/config.js'), { places } = await import('../lib/places.js'), none = [];
  for (const [cc, c] of Object.entries(COUNTRIES)) {
    const l = places(cc); assert.ok(l.length, cc + ' has no places'); assert.ok(l.every(p => p.label && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180), cc);
    if (!c.fee) { none.push(cc); assert.equal(c.plan, null); assert.equal(money(cc, [35000, 80]), 0); continue; }
    for (const [name, lo, hi] of PROBLEMS.flatMap(p => p.causes)) { const a = money(cc, lo), b = money(cc, hi); assert.ok(Number.isSafeInteger(a) && Number.isSafeInteger(b) && a > 0 && a <= b, `${cc} ${name} ${a} ${b}`); }
    assert.ok(Number.isSafeInteger(c.fee) && Number.isSafeInteger(c.plan), cc);
  }
  assert.ok(none.length < 15, none.join()); assert.equal(money('NG', [35000, 80]), 35000); assert.equal(money('US', [35000, 80]), 80); assert.ok(money('GB', [25000, 150]) > 90 && money('GB', [60000, 350]) < 300);
});
test('people find their area by typing, and mechanics are matched by real distance', async () => {
  const u = {}, places = { near: 'Leeds', far: 'York', away: 'London' }; const join = async (k, n, more) => { u[k] = user(); await u[k]('register', { country: 'GB', name: k, phone: '0740012345' + n, password: 'password-1', ...more }); };
  await join('owner', 0); assert.equal((await u.owner('areas', { q: 'leed' }))[0], 'Leeds, England'); assert.equal((await u.owner('areas', {})).length, 8); assert.deepEqual(await u.owner('areas', { q: 'zzzzqq' }), []); await user()('areas', { q: 'a' }, 401);
  const admin = user(); await admin('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' }); let n = 1;
  for (const [k, area] of Object.entries(places)) { await join(k, n++, { role: 'mechanic' }); const m = u[k]; await m('join/profile', { workshop: k, years: 5, area }); await m('join/skills', { skills: [{ skill: 'General repairs', own: 2, years: 5 }] }); await m('join/references', { refs: [{ name: 'One', phone: '07400123468' }, { name: 'Two', phone: '07400123469' }] }); await m('join/submit', {});
    const a = (await admin('state')).mechanics.find(x => x.workshop === k); await admin('admin/review', { id: a.id, decision: 'verify', checks: { identity: true, workshop: true, references: true }, refScore: 4, skills: { 'General repairs': 4 } }); await m('available', { on: true }); }
  const names = async b => (await u.owner('nearby', { problem: 'brk', ...b })).map(m => m.workshop);
  assert.deepEqual(await names({ area: 'Leeds, England' }), ['near']); assert.deepEqual(await names({ area: 'nowhere', lat: 53.79, lng: -1.54 }), ['near']);
  await u.near('available', { on: false }); assert.deepEqual(await names({ area: 'Leeds' }), ['near', 'far']); assert.ok(km(53.8, -1.55, 53.96, -1.08) < 60); // nobody close is free, so we look further, but never as far as London
  const carId = (await u.owner('cars', { brand: 'Ford', model: 'Focus', type: 'h', year: 2015, colour: 'Blue' })).id, e = await u.owner('estimates', { problem: 'brk', carId, answers: ['Normal', 'No noise'] });
  assert.ok(e.causes.every(c => c[1] > 0) && e.ranges.length === 3 && e.ranges.every(r => r[0] <= r[1])); await u.owner('jobs', { estimateId: e.id, range: 1, area: 'York' }); assert.ok((await u.far('state')).invites[0].km < 2);
});
test('without a price guide no price is shown, and the mechanic sets it', async () => {
  const owner = user(), mech = user(), admin = user(), here = { area: 'Maracay', lat: 10.25, lng: -67.6 };
  await owner('register', { country: 'VE', name: 'Ann', phone: '04121234556', password: 'password-1' }); await mech('register', { role: 'mechanic', country: 'VE', name: 'Bob', phone: '04121234557', password: 'password-2' }); await admin('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' });
  await mech('join/profile', { workshop: 'Bob Motors', years: 5, area: 'Nowhere at all' }, 400); await mech('join/profile', { workshop: 'Bob Motors', years: 5, ...here }); await mech('join/skills', { skills: [{ skill: 'General repairs', own: 2, years: 5 }] }); await mech('join/references', { refs: [{ name: 'One', phone: '04121234558' }, { name: 'Two', phone: '04121234559' }] }); await mech('join/submit', {});
  const m = (await admin('state')).mechanics[0]; await admin('admin/review', { id: m.id, decision: 'verify', checks: { identity: true, workshop: true, references: true }, refScore: 4, skills: { 'General repairs': 4 } }); await mech('available', { on: true });
  const carId = (await owner('cars', { brand: 'Ford', model: 'Focus', type: 'h', year: 2015, colour: 'Blue' })).id, e = await owner('estimates', { problem: 'brk', carId, answers: ['Soft or sinks down', 'No noise'] });
  assert.match(e.stop, /Don't drive/); assert.deepEqual(e.ranges, [[0, 0]]); assert.ok(e.causes.length && e.causes.every(c => c[1] === 0 && c[2] === 0));
  await owner('jobs', { estimateId: e.id, range: 1, area: 'Nowhere at all' }, 400); const { id } = await owner('jobs', { estimateId: e.id, range: 1, ...here });
  assert.equal((await mech('state')).invites[0].area.split(',')[0], 'Near Maracay'); await mech('act', { jobId: id, action: 'accept' }, 400); await mech('act', { jobId: id, action: 'counter', price: 120 });
  const j = (await owner('state')).jobs[0]; assert.equal(j.offers[0].price, 120); assert.equal(j.fee, 0);
  await owner('org', { name: 'Maracay Vans' }); assert.equal((await owner('state')).org.monthly, null);
});
test.after(() => stop(server));
