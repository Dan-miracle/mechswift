import test from 'node:test';
import assert from 'node:assert/strict';
import { stop } from './setup.js';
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
test('without a price guide no price is shown, and the mechanic sets it', async () => {
  const owner = user(), mech = user(), admin = user(), here = { area: 'Leeds', lat: 53.8, lng: -1.55 };
  await owner('register', { country: 'GB', name: 'Ann', phone: '07400123456', password: 'password-1' }); await mech('register', { role: 'mechanic', country: 'GB', name: 'Bob', phone: '07400123457', password: 'password-2' }); await admin('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' });
  await mech('join/profile', { workshop: 'Bob Motors', years: 5, area: 'Leeds' }, 400); await mech('join/profile', { workshop: 'Bob Motors', years: 5, ...here }); await mech('join/skills', { skills: [{ skill: 'General repairs', own: 2, years: 5 }] }); await mech('join/references', { refs: [{ name: 'One', phone: '07400123458' }, { name: 'Two', phone: '07400123459' }] }); await mech('join/submit', {});
  const m = (await admin('state')).mechanics[0]; await admin('admin/review', { id: m.id, decision: 'verify', checks: { identity: true, workshop: true, references: true }, refScore: 4, skills: { 'General repairs': 4 } }); await mech('available', { on: true });
  const carId = (await owner('cars', { brand: 'Ford', model: 'Focus', type: 'h', year: 2015, colour: 'Blue' })).id, e = await owner('estimates', { problem: 'brk', carId, answers: ['Soft or sinks down', 'No noise'] });
  assert.match(e.stop, /Don't drive/); assert.deepEqual(e.ranges, [[0, 0]]); assert.ok(e.causes.length && e.causes.every(c => c[1] === 0 && c[2] === 0));
  await owner('jobs', { estimateId: e.id, range: 1, area: 'Leeds' }, 400); const { id } = await owner('jobs', { estimateId: e.id, range: 1, ...here });
  assert.equal((await mech('state')).invites[0].area, 'Leeds'); await mech('act', { jobId: id, action: 'accept' }, 400); await mech('act', { jobId: id, action: 'counter', price: 120 });
  const j = (await owner('state')).jobs[0]; assert.equal(j.offers[0].price, 120); assert.equal(j.fee, 0);
  await owner('org', { name: 'Leeds Vans' }); assert.equal((await owner('state')).org.monthly, null);
});
test.after(() => stop(server));
