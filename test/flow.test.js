import test from 'node:test';
import assert from 'node:assert/strict';
import { stop } from './setup.js';
const { server } = await import('../server.js'), { all, run } = await import('../lib/db.js'), { sweep } = await import('../lib/jobs.js');
if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}`;
class User { async call(p, b, want = 200) { const r = await fetch(base + '/api/' + p, { method: b ? 'POST' : 'GET', headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), cookie: this.c || '' }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) this.c = s.split(';')[0]; const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch {} assert.equal(r.status, want, p + ': ' + t); return j; } state() { return this.call('state'); } act(jobId, action, more, want) { return this.call('act', { jobId, action, ...more }, want); } }
const join = async (n, x = {}) => { const u = new User(); await u.call('register', { country: 'NG', name: 'Test ' + n, phone: '0100000010' + n, password: 'password-' + n, ...x }); return u; };
const REFS = [{ name: 'Customer one', phone: '01000000901' }, { name: 'Customer two', phone: '01000000902' }], CHECKS = { identity: true, workshop: true, references: true };
const mechanic = async (n, area) => { const m = await join(n, { role: 'mechanic' }); await m.call('join/profile', { workshop: 'Shop ' + n, area, years: 4 }); await m.call('join/skills', { skills: [{ skill: 'Brakes', own: 2, years: 4 }, { skill: 'General repairs', own: 2, years: 4 }] }); await m.call('join/references', { refs: REFS }); await m.call('join/submit', {}); return m; };
const verify = (id, x = {}) => ({ id, decision: 'verify', checks: CHECKS, refScore: 4, skills: { Brakes: 4, 'General repairs': 3 }, ...x });
const admin = new User(); await admin.call('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' });
const owner = await join(1), m1 = await mechanic(2, 'Yaba'), m2 = await mechanic(3, 'Surulere'), other = await join(4);
const car = (await owner.call('cars', { brand: 'Toyota', model: 'Corolla', type: 's', year: 2012, colour: 'Silver', plate: 'ABC' })).id;
const est = (x = {}) => owner.call('estimates', { problem: 'brk', carId: car, answers: ['Soft or sinks down', 'No noise'], ...x });
const ask = async (x = {}, want) => owner.call('jobs', { estimateId: (await est()).id, range: 1, area: 'Yaba', ...x }, want);
const top = async u => (await u.state()).jobs[0];

test('unverified mechanics get nothing, and only an admin can verify', async () => {
  await m1.call('available', { on: true }, 403); await ask({}, 409); await m1.call('admin/review', verify(3), 403);
  for (const m of (await admin.state()).mechanics) await admin.call('admin/review', verify(m.id));
  await m1.call('available', { on: true }); await m2.call('available', { on: true });
});
test('full repair: counter-offer, firm price, approval, rating', async () => {
  const e = await est(); assert.match(e.stop, /Don't drive/); assert.equal(e.source, 'rules');
  const { id } = await owner.call('jobs', { estimateId: e.id, range: 1, area: 'Yaba' });
  await owner.call('jobs', { estimateId: e.id, range: 1, area: 'Yaba' }, 409);
  const inv = (await m1.state()).invites[0]; assert.equal(inv.id, id); assert.equal(inv.owner_phone, undefined); assert.equal(inv.car.plate, undefined); assert.equal(inv.lat, undefined);
  await m1.act(id, 'accept'); await m1.act(id, 'accept', {}, 409); await m2.act(id, 'counter', { price: 200000 });
  const j = await top(owner); assert.deepEqual(j.offers.map(o => o.price), [e.ranges[1][1], 200000]);
  await other.act(id, 'cancel', {}, 404); await m1.act(id, 'choose', {}, 404);
  await owner.act(id, 'choose', { mechanicId: j.offers[0].id }); assert.equal((await m2.state()).invites.length, 0); await m2.act(id, 'arrive', {}, 404);
  assert.equal((await top(m1)).car.plate, 'ABC'); await m1.act(id, 'done', {}, 409); await m1.act(id, 'arrive');
  await m1.act(id, 'quote', { fault: 'Caliper', parts: -1, labour: 5 }, 400); await m1.act(id, 'quote', { fault: '=Caliper', parts: 90000, labour: 40000 });
  await m1.act(id, 'approve', {}, 404); await m1.act(id, 'done', {}, 409); await owner.act(id, 'approve'); await m1.act(id, 'done'); await owner.act(id, 'rate', { rating: 9 }, 400); await owner.act(id, 'rate', { rating: 5 });
  const f = await top(owner); assert.equal(f.status, 'closed'); assert.equal(f.final, 130000); assert.equal(f.mechanic.rating, 5);
  assert.match(await admin.call('admin/jobs.csv'), /"'=Caliper"/); await owner.call('admin/jobs.csv', null, 403);
});
test('a direct request that is declined goes to others', async () => {
  const [near] = await owner.call('nearby', { area: 'Yaba' }); const { id } = await ask({ mechanicId: near.id }); const first = near.workshop === 'Shop 2' ? m1 : m2, second = first === m1 ? m2 : m1;
  assert.equal((await second.state()).invites.length, 0); await first.act(id, 'decline'); assert.equal((await second.state()).invites.length, 1); await owner.act(id, 'cancel'); assert.equal((await second.state()).invites.length, 0);
});
test('late replies are refused, and asking again reopens them', async () => {
  const { id } = await ask(); await run('UPDATE invites SET expires=1 WHERE job_id=?', id); await m1.act(id, 'accept', {}, 409); await sweep(); await sweep(); assert.equal((await top(owner)).waiting, 0); await m1.act(id, 'accept', {}, 409); await owner.act(id, 'retry'); assert.equal((await top(owner)).waiting, 2); await owner.act(id, 'cancel');
});
test('asking another mechanic after a high quote leaves out the first', async () => {
  const { id } = await ask(); await m1.act(id, 'accept'); await owner.act(id, 'choose', { mechanicId: (await top(owner)).offers[0].id }); await m1.act(id, 'arrive'); await m1.act(id, 'quote', { fault: 'Discs', parts: 300000, labour: 1 });
  await m2.call('available', { on: false }); await m2.call('available', { on: true }); await owner.act(id, 'another'); const j = await top(owner); assert.equal(j.status, 'asking'); assert.equal(j.fees_owed, 5000); assert.equal((await m1.state()).invites.length, 0); await owner.act(id, 'cancel');
});
test('fixed jobs skip the quote; booking later works when mechanics are off', async () => {
  const e = await est({ problem: 'oil', answers: [] }), { id } = await owner.call('jobs', { estimateId: e.id, range: 0, area: 'Yaba' }); await m2.act(id, 'accept'); await owner.act(id, 'choose', { mechanicId: (await top(owner)).offers[0].id }); await m2.act(id, 'arrive'); assert.equal((await top(owner)).status, 'approved'); await m2.act(id, 'done'); await owner.act(id, 'rate', { rating: 4 });
  await m1.call('available', { on: false }); const m = (await owner.call('nearby', { area: 'Yaba' })).find(x => !x.available); await ask({ mechanicId: m.id }, 409); const b = await ask({ mechanicId: m.id, whenAt: Date.now() + 86400_000 }); assert.equal((await m1.state()).invites[0].id, b.id); await owner.act(b.id, 'cancel');
});
test('mechanics see the car details the owner saved', async () => { await owner.call('cars/details', { id: car, year: 2012, colour: 'Silver', plate: 'ABC', fuel: 'Petrol', gearbox: 'Automatic', mileage: 148000 }); const { id } = await ask(); const c = (await m2.state()).invites[0].car; assert.deepEqual([c.fuel, c.gearbox, c.mileage], ['Petrol', 'Automatic', 148000]); await owner.act(id, 'cancel'); });
test('the owner can say what they think is wrong, and the mechanic sees it', async () => {
  const more = { guess: '  Worn <pads>  ', details: 'Squeals downhill', started: 'This week', drives: "No, it won't move" }, e = await est({ answers: ['Normal', 'No noise'], ...more }); assert.equal(e.stop, null);
  const { id } = await owner.call('jobs', { estimateId: e.id, range: 1, area: 'Yaba' }), i = (await m2.state()).invites[0];
  assert.deepEqual([i.guess, i.details, i.started, i.drives], ['Worn <pads>', 'Squeals downhill', 'This week', "No, it won't move"]); assert.match(await admin.call('admin/jobs.csv'), /Worn <pads>/); await owner.act(id, 'cancel');
  await est({ started: 'Last year' }, 400).then(() => assert.fail('odd answer accepted'), x => assert.match(x.message, /Choose one of the answers/));
});
test('a car that does not feel safe always gets a warning', async () => { const calm = { answers: ['Normal', 'No noise'] }; assert.equal((await est(calm)).stop, null); assert.match((await est({ ...calm, drives: "It doesn't feel safe" })).stop, /may not be safe to drive/); });
test('photos are private', async () => {
  const { id } = await owner.call('photos', { data: 'data:image/png;base64,iVBORw0KGgo=' }), e = await est({ photo: id }); await owner.call('files/' + id); await other.call('files/' + id, null, 404); await m2.call('files/' + id, null, 404);
  await owner.call('jobs', { estimateId: e.id, range: 0, area: 'Yaba' }); await m2.call('files/' + id); await owner.call('photos', { data: 'data:image/svg+xml;base64,AAAA' }, 400);
});
test('the website, app and credits open, and every linked file exists', async () => {
  for (const [p, t] of [['/', 'Know the price'], ['/app', '/app.js'], ['/mechanics', 'Join as a mechanic'], ['/credits', 'GeoNames'], ['/credits', '<h2>Photos']]) { const r = await fetch(base + p), h = await r.text(); assert.equal(r.status, 200); assert.ok(h.includes(t)); for (const [, f] of h.matchAll(/(?:src|href)="(\/[\w./-]+)(?:\?[^"]*)?"/g)) assert.equal((await fetch(base + f)).status, 200, f); }
});
test('every page can be light or dark, and colours come from the shared list', async () => {
  for (const p of ['/', '/app', '/mechanics', '/credits']) assert.match(await (await fetch(base + p)).text(), /<head>.*<script src="\/theme\.js"><\/script>.*stylesheet/s, p);
  for (const f of ['/style.css', '/site.css']) { const css = await (await fetch(base + f)).text(); assert.match(css, /\[data-theme=dark\]\{color-scheme:dark\}/); for (const [, v] of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(css.includes(v + ':') || v === '--n', f + ' ' + v); }
});
test('bad sign-ins, other sites and odd paths are refused', async () => {
  const u = new User(); await u.call('cars', { brand: 'x' }, 401); for (let i = 0; i < 8; i++) await u.call('login', { country: 'NG', phone: '01000000101', password: 'wrong' }, 401); await u.call('login', { country: 'NG', phone: '01000000101', password: 'password-1' }, 429);
  assert.equal((await fetch(base + '/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'https://evil.example' }, body: '{}' })).status, 403); assert.equal((await fetch(base + '/..%2flib/db.js')).status, 404); assert.equal((await fetch(base + '/api/constructor')).status, 404);
  assert.ok(!JSON.stringify(await owner.state()).includes('"pass"'));
});
test('row level security is on for every table', async () => { assert.deepEqual(await all("SELECT tablename FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity"), []); });
test('two taps at once send one request and pick one mechanic', async () => {
  await m1.call('available', { on: true }); await m2.call('available', { on: true }); const e = await est(), body = { estimateId: e.id, range: 1, area: 'Yaba' };
  const tries = await Promise.allSettled([owner.call('jobs', body), owner.call('jobs', body)]); assert.equal(tries.filter(t => t.status === 'fulfilled').length, 1); const id = tries.find(t => t.value).value.id;
  await m1.act(id, 'accept'); await m2.act(id, 'accept'); const { offers } = await top(owner), picks = await Promise.allSettled(offers.map(o => owner.act(id, 'choose', { mechanicId: o.id }))); assert.equal(picks.filter(p => p.status === 'fulfilled').length, 1); await owner.act(id, 'cancel');
});
test.after(() => stop(server));
