import test from 'node:test';
import assert from 'node:assert/strict';
import { stop } from './setup.js';
const { server } = await import('../server.js'), { grade } = await import('../lib/mechanics.js');
if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}/api/`;
const user = () => { let c = ''; return async (p, b, want = 200) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), cookie: c }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) c = s.split(';')[0]; const t = await r.text(); assert.equal(r.status, want, p + ': ' + t); try { return JSON.parse(t); } catch { return t; } }; };
let n = 0; const join = async (x = {}) => { const u = user(); await u('register', { country: 'NG', name: 'Person ' + ++n, phone: '0100000030' + n, password: 'password-1', ...x }); return u; };
const admin = user(); await admin('login', { country: 'NG', phone: '01000000099', password: 'admin-pass-1' });
const owner = await join(), mech = await join({ role: 'mechanic' }), rival = await join({ role: 'mechanic' }), PDF = 'data:application/pdf;base64,JVBERi0=';
const checks = { identity: true, workshop: true, references: true }, refs = [{ name: 'Musa', phone: '01000000901' }, { name: 'Ngozi', phone: '01000000902' }], id = (await mech('state')).me.id;
const mech1 = async () => (await admin('state')).mechanics.find(m => m.id === id);

test('an application is saved step by step and cannot be sent half done', async () => {
  assert.equal((await mech('state')).mech.status, 'draft'); await mech('join/submit', {}, 400);
  await mech('join/profile', { workshop: 'Musa Autos', area: 'Yaba', years: 10, about: 'Brakes', brands: ['Toyota', 'Toyota'] }); await mech('join/skills', { skills: [{ skill: 'Rockets', own: 1, years: 1 }] }, 400); await mech('join/skills', { skills: [{ skill: 'Brakes', own: 4, years: 1 }] }, 400);
  await mech('join/skills', { skills: [{ skill: 'Brakes', own: 3, years: 9 }, { skill: 'Engine', own: 1, years: 2 }] }); await mech('join/submit', {}, 400);
  await mech('join/references', { refs: [refs[0], refs[0]] }, 400); await mech('join/references', { refs: [refs[0], { name: 'Me', phone: '01000000302' }] }, 400); await mech('join/references', { refs });
  await mech('join/submit', {}); const m = (await mech('state')).mech; assert.equal(m.status, 'pending'); assert.deepEqual(m.brands, ['Toyota']); assert.equal(m.checks, undefined); await owner('join/submit', {}, 403);
});
let file, qual;
test('a certificate is seen by its mechanic and admins only', async () => {
  file = (await mech('certificates', { data: PDF })).id; await mech('certificates', { data: 'data:text/html;base64,AAAA' }, 400); await owner('certificates', { data: PDF }, 403); await rival('join/qualification', { kind: 'degree', title: 'BEng', school: 'Uni', year: 2015, file }, 400);
  await mech('join/qualification', { kind: 'magic', title: 'BEng', school: 'Uni', year: 2015 }, 400); qual = (await mech('join/qualification', { kind: 'degree', title: 'BEng', school: 'Uni', year: 2015, file })).id;
  await mech('files/' + file); await admin('files/' + file); await owner('files/' + file, null, 404); await rival('files/' + file, null, 404); await rival('join/qualification/remove', { id: qual }, 404);
});
test('nobody is verified before every check and one passed skill test', async () => {
  const b = { id, decision: 'verify', checks, refScore: 5, skills: { Brakes: 5 }, quals: { [qual]: true } };
  await mech('admin/review', b, 403); await admin('admin/review', { ...b, checks: { identity: true } }, 400); await admin('admin/review', { ...b, skills: { Brakes: 2 } }, 400); await admin('admin/review', { ...b, skills: { Brakes: 9 } }, 400); assert.equal((await mech1()).status, 'pending'); await owner('mechanic', { id }, 404);
  await admin('admin/review', { id, decision: 'back' }, 400); await admin('admin/review', { id, decision: 'back', note: 'Add your workshop sign.' }); assert.equal((await mech('state')).mech.note, 'Add your workshop sign.'); await admin('admin/review', b, 409); await mech('join/submit', {});
  const g = await admin('admin/review', b); assert.deepEqual([g.score, g.level], [50 + 13 + 20 + 10, 'Expert']);
});
test('owners see only tested skills and checked qualifications', async () => {
  await mech('join/qualification', { kind: 'trade', title: 'Unchecked paper', school: 'X', year: 2010 }); const p = await owner('mechanic', { id }); assert.deepEqual(p.skills, [['Brakes', 5]]); assert.deepEqual(p.quals.map(q => q.title), ['BEng']); assert.equal(p.level, 'Expert');
  assert.ok(!/refs|Musa"|file|checks|01000000901/.test(JSON.stringify(p))); assert.ok((await mech1()).fresh); await mech('mechanic', { id }, 403);
});
test('requests go only to mechanics tested for the problem', async () => {
  const see = async p => (await owner('nearby', { area: 'Yaba', problem: p })).length; assert.equal(await see('brk'), 1); assert.equal(await see('ac'), 0); assert.equal(await see('oth'), 1);
});
test('a verified mechanic can add skills but not change what we checked', async () => {
  await mech('join/profile', { workshop: 'New', area: 'Ikeja', years: 40 }, 403); await mech('join/references', { refs }, 403); await mech('join/skills', { skills: [{ skill: 'Tyres', own: 3, years: 1 }] }, 400); await mech('join/skills', { skills: [{ skill: 'Brakes', own: 1, years: 9 }, { skill: 'Tyres', own: 3, years: 1 }] });
  assert.deepEqual((await owner('mechanic', { id })).skills, [['Brakes', 5]]); await mech('join/qualification/remove', { id: qual }); assert.equal((await owner('mechanic', { id })).level, 'Skilled'); await mech('files/' + file, null, 404);
});
test('a suspended mechanic disappears and cannot change anything', async () => {
  await mech('available', { on: true }); await admin('admin/review', { id, decision: 'suspend', checks, skills: { Brakes: 5 } }); assert.equal((await owner('nearby', { area: 'Yaba' })).length, 0); await mech('available', { on: true }, 403); await mech('join/skills', { skills: [{ skill: 'Brakes', own: 1, years: 1 }] }, 403);
});
test('skill without a degree can reach the top level, and paper alone cannot', () => {
  const q = [{ kind: 'degree', checked: 1 }]; assert.equal(grade({ years: 15, ref_score: 5 }, [{ tested: 5 }], [{ kind: 'apprentice', checked: 1 }]).level, 'Expert'); assert.equal(grade({ years: 1, ref_score: 3 }, [{ tested: 3 }], q).level, 'Verified'); assert.equal(grade({ years: 1, ref_score: 0 }, [{ tested: 3 }], [{ kind: 'degree', checked: 0 }]).parts.qualification, 0);
});
test.after(() => stop(server));
