// Sends emails to a stand-in for Brevo, so no real email leaves and no key is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { stop } from './setup.js';
const sent = []; let down = false; const brevo = http.createServer(async (q, r) => { let s = ''; for await (const c of q) s += c; if (down) { r.writeHead(500); return r.end('{}'); } sent.push({ key: q.headers['api-key'], ...JSON.parse(s) }); r.writeHead(201, { 'Content-Type': 'application/json' }); r.end('{"messageId":"1"}'); });
await new Promise(r => brevo.listen(0, r)); Object.assign(process.env, { BREVO_API_KEY: 'k', MAIL_FROM: 'jobs@example.com', BREVO_URL: `http://localhost:${brevo.address().port}`, NO_PROXY: 'localhost', SITE_URL: 'https://example.com/' });
const { server } = await import('../server.js'), { sweep } = await import('../lib/jobs.js'); if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}/api/`, user = () => { let cookie = ''; return async (p, b, want = 200) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: b && JSON.stringify(b) }); cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; const t = await r.json(); assert.equal(r.status, want, p + ': ' + t.error); return t; }; };
const until = async n => { for (let i = 0; i < 100 && sent.length < n; i++) await new Promise(r => setTimeout(r, 20)); assert.equal(sent.length, n); return sent.at(-1); };
const owner = user(), mech = user(), other = user(), admin = user(); let mid, carId;
await owner('register', { country: 'NG', name: 'Secret Owner', phone: '01000000301', password: 'password-1' }); for (const [u, n] of [[mech, 2], [other, 3]]) await u('register', { role: 'mechanic', country: 'NG', name: 'Mech', phone: '0100000030' + n, password: 'password-1' });
await admin('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' });
const request = async () => { const e = await owner('estimates', { problem: 'brk', carId, answers: ['Normal', 'No noise'] }); return (await owner('jobs', { estimateId: e.id, range: 0, area: 'Yaba' })).id; };
test('an address counts only after its code is typed in', async () => {
  assert.equal((await user()('config')).mail, true); await owner('email', { email: 'a@b.com' }, 403); await user()('email', { email: 'a@b.com' }, 401); for (const e of ['', 'nope', 'a@b', 'a@b.com,c@d.com', 'a b@c.com']) await mech('email', { email: e }, 400);
  await mech('email', { email: ' Mech@Example.com ' }); const m = await until(1), code = /\d{6}/.exec(m.subject)[0]; assert.deepEqual([m.key, m.to, m.sender.email], ['k', [{ email: 'mech@example.com' }], 'jobs@example.com']);
  let me = (await mech('state')).me; assert.equal(me.email, null); assert.equal(me.emailNew, 'mech@example.com'); await mech('email/confirm', { code: code === '000000' ? '000001' : '000000' }, 400); await other('email/confirm', { code }, 400);
  await mech('email/confirm', { code }); me = (await mech('state')).me; assert.equal(me.email, 'mech@example.com'); await mech('email/confirm', { code }, 400);
});
test('a new request is emailed once, without private details, and only to confirmed addresses', async () => {
  for (const u of [mech, other]) { await u('join/profile', { workshop: 'Shop', area: 'Yaba', years: 3 }); await u('join/skills', { skills: [{ skill: 'General repairs', own: 2, years: 3 }] }); await u('join/references', { refs: [{ name: 'One', phone: '01000000901' }, { name: 'Two', phone: '01000000902' }] }); await u('join/submit', {}); }
  mid = (await mech('state')).me.id; for (const { id } of (await admin('state')).mechanics) await admin('admin/review', { id, decision: 'verify', checks: { identity: true, workshop: true, references: true }, refScore: 4, skills: { 'General repairs': 4 } });
  assert.match((await until(2)).subject, /verified/); for (const u of [mech, other]) await u('available', { on: true }); carId = (await owner('cars', { brand: 'Kia', model: 'Rio', type: 'h', year: 2015, colour: 'Blue', plate: 'SECRET1' })).id;
  const id = await request(); await sweep(); await sweep(); const m = await until(3), all = JSON.stringify(m); assert.match(m.subject, /^New job near you: .*Kia Rio 2015/); assert.match(m.textContent, /Yaba/); assert.match(m.textContent, /₦/); assert.match(m.textContent, /within 10 minutes/); assert.match(m.textContent, /https:\/\/example\.com\/app/);
  for (const x of ['SECRET1', 'Secret', '1000000301', '6.5', '3.3']) assert.ok(!all.includes(x), x);
  await mech('act', { jobId: id, action: 'accept' }); await owner('act', { jobId: id, action: 'choose', mechanicId: mid }); assert.match((await until(4)).subject, /You got the job/);
  await mech('act', { jobId: id, action: 'arrive' }); await mech('act', { jobId: id, action: 'quote', fault: 'Pads', parts: 100, labour: 100 }); await owner('act', { jobId: id, action: 'approve' }); assert.match((await until(5)).subject, /approved/);
});
test('a broken email service never stops a job, and turning alerts off stops them', async () => {
  down = true; const id = await request(); await sweep(); await mech('act', { jobId: id, action: 'accept' }); await owner('act', { jobId: id, action: 'choose', mechanicId: mid }); await other('email', { email: 'x@example.com' }, 502); down = false;
  await new Promise(r => setTimeout(r, 100)); await mech('email/off', {}); assert.equal((await mech('state')).me.email, null); await owner('act', { jobId: id, action: 'cancel' }); await request(); await sweep(); await new Promise(r => setTimeout(r, 100)); assert.equal(sent.length, 5);
});
test.after(async () => { await stop(server); brevo.close(); brevo.closeAllConnections(); });
