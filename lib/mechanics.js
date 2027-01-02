// How a mechanic joins: they fill in an application, we check it and test them, and a score sets their level.
import { add, all, get, ref, run, tx } from './db.js';
import { bad, int, text } from './util.js';
import { APP_NAME, SKILLS, OWN, CHECKS, QUALS, POINTS, FULL_YEARS, LEVELS, PASS } from './config.js';
import { normalPhone } from './auth.js';

const NOW = () => new Date().getFullYear(), list = v => Array.isArray(v) ? v : [];
const mine = id => get('SELECT * FROM mechanics WHERE user_id=?', id);
async function open(id, ...allowed) { const m = await get('SELECT * FROM mechanics WHERE user_id=? FOR UPDATE', id); if (!allowed.includes(m.status)) throw bad(m.status === 'suspended' ? 'Your account is suspended.' : `We already checked this. Contact the ${APP_NAME} team to change it.`, 403); return m; }

export const saveProfile = (id, b, place) => tx(async () => {
  await open(id, 'draft', 'pending'); if (!place) throw bad('Choose your workshop area.');
  await run('UPDATE mechanics SET workshop=?,area=?,lat=?,lng=?,years=?,about=?,brands=? WHERE user_id=?', text(b.workshop, 'Workshop name'), place.area.replace(/^Near /, ''), place.lat, place.lng, int(b.years, 'Years of experience', 0, 70),
    String(b.about || '').trim().slice(0, 400), JSON.stringify([...new Set(list(b.brands).map(x => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 12)), id);
});
export const saveSkills = (id, b) => tx(async () => {
  const m = await open(id, 'draft', 'pending', 'verified'), l = list(b.skills); if (!l.length) throw bad('Choose at least one kind of work.');
  const seen = new Set(), rows = l.map(s => { if (!SKILLS.includes(s?.skill) || seen.has(s.skill)) throw bad('That kind of work is not on the list.'); seen.add(s.skill); return [s.skill, int(s.own, 'Skill level', 1, OWN.length), int(s.years, `Years of ${s.skill.toLowerCase()}`, 0, 70)]; });
  if (m.status === 'verified' && !(await all('SELECT skill FROM skills WHERE user_id=? AND tested>=?', id, PASS)).some(s => seen.has(s.skill))) throw bad('Keep at least one skill you passed a test for.');
  await run('DELETE FROM skills WHERE user_id=? AND NOT skill=ANY(?)', id, [...seen]);
  for (const r of rows) await run('INSERT INTO skills(user_id,skill,own,years) VALUES(?,?,?,?) ON CONFLICT(user_id,skill) DO UPDATE SET own=EXCLUDED.own,years=EXCLUDED.years', id, ...r); // a passed test stays passed
  await rescore(id);
});
export const addQualification = (id, b) => tx(async () => {
  await open(id, 'draft', 'pending', 'verified'); if (!Object.hasOwn(QUALS, b.kind)) throw bad('Choose the kind of qualification.');
  if ((await get('SELECT COUNT(*) n FROM qualifications WHERE user_id=?', id)).n >= 10) throw bad('You can add up to 10 qualifications.');
  const f = b.file ? await get("SELECT id FROM files WHERE id=? AND user_id=? AND kind='certificate'", String(b.file), id) : null; if (b.file && !f) throw bad('Add the certificate again.');
  return { id: await add('INSERT INTO qualifications(user_id,kind,title,school,year,file) VALUES(?,?,?,?,?,?)', id, b.kind, text(b.title, 'Name of the qualification', 100), text(b.school, 'School, company or workshop', 100), int(b.year, 'Year finished', 1950, NOW()), f?.id ?? null) };
});
export const removeQualification = (id, qid) => tx(async () => {
  await open(id, 'draft', 'pending', 'verified'); const q = await get('SELECT file FROM qualifications WHERE id=? AND user_id=?', ref(qid), id); if (!q) throw bad('Not found.', 404);
  await run('DELETE FROM qualifications WHERE id=?', ref(qid)); if (q.file && !await get('SELECT 1 FROM qualifications WHERE file=?', q.file)) await run('DELETE FROM files WHERE id=?', q.file); await rescore(id);
});
export const saveRefs = (user, b) => tx(async () => {
  await open(user.id, 'draft', 'pending');
  const l = list(b.refs).slice(0, 2).map((r, i) => ({ name: text(r?.name, `Name of customer ${i + 1}`), phone: normalPhone(r?.phone, user.country) })); if (l.length < 2) throw bad('Add two customers.');
  if (l[0].phone === l[1].phone || l.some(r => r.phone === user.phone)) throw bad('Use two different customers, not your own number.');
  await run('UPDATE mechanics SET refs=? WHERE user_id=?', JSON.stringify(l), user.id);
});
const missing = (m, skills) => [!m.workshop && 'your workshop', !skills.length && 'your skills', JSON.parse(m.refs).length < 2 && 'two customers we can call'].filter(Boolean);
export const submit = id => tx(async () => {
  const m = await open(id, 'draft'), gaps = missing(m, await all('SELECT 1 FROM skills WHERE user_id=?', id)); if (gaps.length) throw bad(`Before you send it, add ${gaps.join(' and ')}.`);
  await run("UPDATE mechanics SET status='pending',note=NULL,submitted=? WHERE user_id=?", Date.now(), id);
});

/** Works out the score from what we checked ourselves. What a mechanic says about their own level never counts. */
export function grade(m, skills, quals) {
  const tested = skills.filter(s => s.tested > 0), best = Math.max(0, ...quals.filter(q => q.checked).map(q => QUALS[q.kind][1]));
  const parts = { practical: tested.length ? Math.round(tested.reduce((a, s) => a + s.tested, 0) / tested.length / 5 * POINTS.practical) : 0, experience: Math.round(Math.min(m.years || 0, FULL_YEARS) / FULL_YEARS * POINTS.experience), qualification: best, references: Math.round(m.ref_score / 5 * POINTS.references) };
  const score = Object.values(parts).reduce((a, b) => a + b, 0); return { score, parts, level: LEVELS.find(l => score >= l[1])[0] };
}
const full = async m => ({ skills: await all('SELECT skill,own,years,tested FROM skills WHERE user_id=? ORDER BY skill', m.user_id), quals: await all('SELECT id,kind,title,school,year,file,checked FROM qualifications WHERE user_id=? ORDER BY year DESC,id', m.user_id) });
async function rescore(id) { const m = await mine(id); if (m.reviewed == null) return; const f = await full(m), g = grade(m, f.skills, f.quals); await run('UPDATE mechanics SET score=?,level=? WHERE user_id=?', g.score, g.level, id); }
const open2 = m => ({ ...m, available: !!m.available, brands: JSON.parse(m.brands), refs: JSON.parse(m.refs), checks: JSON.parse(m.checks) });
export async function application(id) { const m = await mine(id), f = await full(m), { checks, ref_score, ...own } = open2(m); return { ...own, ...f, owed: await owed(id), parts: m.reviewed == null ? null : grade(m, f.skills, f.quals).parts }; }
// What each mechanic owes us: the fee on every finished job, less what the admin has recorded as paid.
const OWED = "(SELECT COALESCE(SUM(commission),0) FROM jobs WHERE mechanic_id=m.user_id AND status IN('done','closed'))-(SELECT COALESCE(SUM(amount),0) FROM payments WHERE mechanic_id=m.user_id)";
export const owed = async id => Number((await get(`SELECT ${OWED} owed FROM mechanics m WHERE m.user_id=?`, id)).owed);
/** An admin records money a mechanic paid us. It can never be more than they owe. */
export const recordPayment = (admin, b) => tx(async () => {
  const id = ref(b.id), m = await get('SELECT user_id FROM mechanics WHERE user_id=? FOR UPDATE', id); if (!m) throw bad('Not found.', 404);
  const amount = int(b.amount, 'Amount', 1, 1e12); if (amount > await owed(id)) throw bad('That is more than they owe. Refresh the page and check.', 409);
  await run('INSERT INTO payments(mechanic_id,admin_id,amount,at) VALUES(?,?,?,?)', id, admin.id, amount, Date.now()); return {};
});
export async function applications() {
  const l = await all(`SELECT u.id,u.name,u.phone,u.country,u.created,m.*,${OWED} owed FROM mechanics m JOIN users u ON u.id=m.user_id ORDER BY u.id DESC`), sk = await all('SELECT user_id,skill,own,years,tested FROM skills ORDER BY skill'), q = await all('SELECT id,user_id,kind,title,school,year,file,checked FROM qualifications ORDER BY year DESC,id');
  return l.map(m => { const skills = sk.filter(s => s.user_id === m.id), quals = q.filter(x => x.user_id === m.id); return { ...open2(m), owed: Number(m.owed), skills, quals, ...(m.reviewed == null ? {} : { parts: grade(m, skills, quals).parts }), fresh: m.status === 'verified' && (skills.some(s => !s.tested) || quals.some(x => !x.checked)) }; });
}

/** An admin saves what they found, then may verify, send back or suspend. Every decision is kept in reviews. */
export const review = (admin, b) => tx(async () => {
  const id = ref(b.id), m = await get('SELECT * FROM mechanics WHERE user_id=? FOR UPDATE', id); if (!m) throw bad('Not found.', 404);
  if (!['save', 'verify', 'back', 'suspend'].includes(b.decision)) throw bad('Unknown decision.');
  const checks = Object.fromEntries(Object.keys(CHECKS).map(k => [k, b.checks?.[k] === true])), refScore = int(b.refScore ?? 0, 'References mark', 0, 5), note = String(b.note || '').trim().slice(0, 500) || null, f = await full(m);
  for (const s of f.skills) { s.tested = int(b.skills?.[s.skill] ?? 0, `${s.skill} mark`, 0, 5); await run('UPDATE skills SET tested=? WHERE user_id=? AND skill=?', s.tested, id, s.skill); }
  for (const q of f.quals) { q.checked = b.quals?.[q.id] === true ? 1 : 0; await run('UPDATE qualifications SET checked=? WHERE id=?', q.checked, q.id); }
  const g = grade({ ...m, ref_score: refScore }, f.skills, f.quals); let status = m.status;
  const ready = () => { const left = Object.keys(CHECKS).filter(k => !checks[k]); if (left.length) throw bad('Finish these first: ' + left.map(k => CHECKS[k].toLowerCase()).join(', ') + '.'); if (!f.skills.some(s => s.tested >= PASS)) throw bad(`The mechanic must score ${PASS} or more in at least one skill test.`); };
  if (b.decision === 'verify') { if (m.status === 'draft') throw bad('The mechanic has not sent the application yet.', 409); ready(); status = 'verified'; }
  if (b.decision === 'save' && m.status === 'verified') ready();
  if (b.decision === 'back') { if (m.status !== 'pending') throw bad('Only a new application can be sent back.', 409); if (!note) throw bad('Write what the mechanic should change.'); status = 'draft'; }
  if (b.decision === 'suspend') status = 'suspended';
  await run('UPDATE mechanics SET status=?,checks=?,ref_score=?,score=?,level=?,note=?,reviewed=?,available=CASE WHEN ?=1 THEN available ELSE 0 END WHERE user_id=?', status, JSON.stringify(checks), refScore, g.score, g.level, b.decision === 'save' ? m.note : note, Date.now(), status === 'verified' ? 1 : 0, id);
  if (status !== 'verified') await run("UPDATE invites SET status='lost' WHERE mechanic_id=? AND status IN('new','offered')", id);
  await run('INSERT INTO reviews(mechanic_id,admin_id,decision,score,note,at) VALUES(?,?,?,?,?,?)', id, admin.id, b.decision, g.score, note, Date.now()); return { ...g, status };
});
