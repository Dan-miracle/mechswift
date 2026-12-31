import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'garavo-')); process.env.PORT = '0'; process.env.ADMIN_PHONE = '01000000099'; process.env.ADMIN_PASSWORD = 'admin-pass-1'; delete process.env.ANTHROPIC_API_KEY;
const { server } = await import('../server.js'), { run } = await import('../lib/db.js'), { sweep } = await import('../lib/jobs.js');
if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}`;
class User { async call(p, b, want = 200) { const r = await fetch(base + '/api/' + p, { method: b ? 'POST' : 'GET', headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), cookie: this.c || '' }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) this.c = s.split(';')[0]; const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch {} assert.equal(r.status, want, p + ': ' + t); return j; } state() { return this.call('state'); } act(jobId, action, more, want) { return this.call('act', { jobId, action, ...more }, want); } }
const join = async (n, x = {}) => { const u = new User(); await u.call('register', { country: 'NG', name: 'Test ' + n, phone: '0100000010' + n, password: 'password-' + n, ...x }); return u; };
const mechanic = (n, area) => join(n, { role: 'mechanic', workshop: 'Shop ' + n, area, skills: ['Brakes'], years: 4, refs: 'Reference one and two' });
const admin = new User(); await admin.call('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' });
const owner = await join(1), m1 = await mechanic(2, 'Yaba'), m2 = await mechanic(3, 'Surulere'), other = await join(4);
const car = (await owner.call('cars', { brand: 'Toyota', model: 'Corolla', type: 's', year: 2012, colour: 'Silver', plate: 'ABC' })).id;
const est = (x = {}) => owner.call('estimates', { problem: 'brk', carId: car, answers: ['Soft or sinks down', 'No noise'], ...x });
const ask = async (x = {}, want) => owner.call('jobs', { estimateId: (await est()).id, range: 1, area: 'Yaba', ...x }, want);
const top = async u => (await u.state()).jobs[0];

test('unverified mechanics get nothing, and only an admin can verify', async () => {
  await m1.call('available', { on: true }, 403); await ask({}, 409); await m1.call('admin/mechanic', { id: 3, status: 'verified' }, 403);
  for (const m of (await admin.state()).mechanics) await admin.call('admin/mechanic', { id: m.id, status: 'verified' });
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
  const { id } = await ask(); run('UPDATE invites SET expires=1 WHERE job_id=?', id); sweep(); assert.equal((await top(owner)).waiting, 0); await m1.act(id, 'accept', {}, 409); await owner.act(id, 'retry'); assert.equal((await top(owner)).waiting, 2); await owner.act(id, 'cancel');
});
test('asking another mechanic after a high quote leaves out the first', async () => {
  const { id } = await ask(); await m1.act(id, 'accept'); await owner.act(id, 'choose', { mechanicId: (await top(owner)).offers[0].id }); await m1.act(id, 'arrive'); await m1.act(id, 'quote', { fault: 'Discs', parts: 300000, labour: 1 });
  await m2.call('available', { on: false }); await m2.call('available', { on: true }); await owner.act(id, 'another'); const j = await top(owner); assert.equal(j.status, 'asking'); assert.equal(j.fees_owed, 5000); assert.equal((await m1.state()).invites.length, 0); await owner.act(id, 'cancel');
});
test('fixed jobs skip the quote; booking later works when mechanics are off', async () => {
  const e = await est({ problem: 'oil', answers: [] }), { id } = await owner.call('jobs', { estimateId: e.id, range: 0, area: 'Yaba' }); await m2.act(id, 'accept'); await owner.act(id, 'choose', { mechanicId: (await top(owner)).offers[0].id }); await m2.act(id, 'arrive'); assert.equal((await top(owner)).status, 'approved'); await m2.act(id, 'done'); await owner.act(id, 'rate', { rating: 4 });
  await m1.call('available', { on: false }); const m = (await owner.call('nearby', { area: 'Yaba' })).find(x => !x.available); await ask({ mechanicId: m.id }, 409); const b = await ask({ mechanicId: m.id, whenAt: Date.now() + 86400_000 }); assert.equal((await m1.state()).invites[0].id, b.id); await owner.act(b.id, 'cancel');
});
test('photos are private', async () => {
  const { id } = await owner.call('photos', { data: 'data:image/png;base64,iVBORw0KGgo=' }), e = await est({ photo: id }); await owner.call('photos/' + id); await other.call('photos/' + id, null, 404); await m2.call('photos/' + id, null, 404);
  await owner.call('jobs', { estimateId: e.id, range: 0, area: 'Yaba' }); await m2.call('photos/' + id); await owner.call('photos', { data: 'data:image/svg+xml;base64,AAAA' }, 400);
});
test('the website, app and credits open, and every linked file exists', async () => {
  for (const [p, t] of [['/', 'Know the price'], ['/app', '/app.js'], ['/credits', 'Photo credits']]) { const r = await fetch(base + p), h = await r.text(); assert.equal(r.status, 200); assert.ok(h.includes(t)); for (const [, f] of h.matchAll(/(?:src|href)="(\/[\w./-]+)(?:\?[^"]*)?"/g)) assert.equal((await fetch(base + f)).status, 200, f); }
});
test('bad sign-ins, other sites and odd paths are refused', async () => {
  const u = new User(); await u.call('cars', { brand: 'x' }, 401); for (let i = 0; i < 8; i++) await u.call('login', { country: 'NG', phone: '01000000101', password: 'wrong' }, 401); await u.call('login', { country: 'NG', phone: '01000000101', password: 'password-1' }, 429);
  assert.equal((await fetch(base + '/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'https://evil.example' }, body: '{}' })).status, 403); assert.equal((await fetch(base + '/..%2flib/db.js')).status, 404); assert.equal((await fetch(base + '/api/constructor')).status, 404);
  assert.ok(!JSON.stringify(await owner.state()).includes('"pass"'));
});
test.after(() => { server.close(); server.closeAllConnections(); });
