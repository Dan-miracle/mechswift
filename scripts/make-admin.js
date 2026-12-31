// With DATABASE_URL set to your Supabase connection string:
// npm run make-admin -- 08012345678 "a long password" NG
import { close, get, run } from '../lib/db.js';
import { hashPass, normalPhone } from '../lib/auth.js';
const [phone, pass, cc = 'NG'] = process.argv.slice(2);
if (!phone || !pass || pass.length < 8) { console.error('Use: npm run make-admin -- <phone> "<password, 8+ characters>" [NG|GH|KE]'); process.exit(1); }
const p = normalPhone(phone, cc), h = await hashPass(pass), u = await get('SELECT role FROM users WHERE phone=?', p);
if (u && u.role !== 'admin') { console.error('That number already belongs to a customer or mechanic.'); process.exit(1); }
if (u) await run('UPDATE users SET pass=? WHERE phone=?', h, p); else await run("INSERT INTO users(role,name,phone,pass,country,created) VALUES('admin','Admin',?,?,?,?)", p, h, cc, Date.now());
console.log('Admin ready:', p);
await close();
