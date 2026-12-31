// Starts the app on separate sample data (data-demo). Never use this on a public server: the passwords are known.
if (process.env.NODE_ENV === 'production') { console.error('The demo cannot run in production.'); process.exit(1); }
const net = await import('node:net'), port = Number(process.env.PORT ?? 3000); // two copies must not open the same data
if (await new Promise(r => { const c = net.connect(port, 'localhost', () => { c.destroy(); r(true); }); c.on('error', () => r(false)); })) { console.error(`MechSwift is already running, or something else uses port ${port}. Open http://localhost:${port} or close the other window first.`); process.exit(1); }
process.env.DATA_DIR = 'data-demo'; delete process.env.DATABASE_URL;
console.log('Starting the sample database. The first start can take a few seconds.');
const { add, get, run } = await import('../lib/db.js'), { hashPass } = await import('../lib/auth.js'), { COUNTRIES } = await import('../lib/config.js'), { review } = await import('../lib/mechanics.js');
if (!await get('SELECT 1 FROM users')) {
  const pass = await hashPass('mechswift-demo'), user = (role, name, phone) => add('INSERT INTO users(role,name,phone,pass,country,created) VALUES(?,?,?,?,?,?)', role, name, phone, pass, 'NG', Date.now());
  const admin = await user('admin', 'Admin', '+2341000000009');
  const o = await user('owner', 'Ada Sample', '+2341000000001'); await run("INSERT INTO cars(user_id,brand,model,type,year,colour,plate,vin) VALUES(?,'Toyota','Corolla','s',2012,'Silver','','')", o);
  const refs = JSON.stringify([{ name: 'Sample customer one', phone: '+2341000000051' }, { name: 'Sample customer two', phone: '+2341000000052' }]);
  const people = [
    ['Emeka Auto Works', 'Yaba', 14, 'Toyota and Honda work, from brakes to gearboxes. I learned under my uncle, then took my trade test.', ['Toyota', 'Honda'], { Brakes: 5, 'General repairs': 5, Engine: 4 }, [['apprentice', 'Motor mechanic apprenticeship', 'Sample workshop', 2011], ['trade', 'Motor vehicle trade test', 'Sample test centre', 2013]], 5],
    ['Tunde Motors', 'Surulere', 6, 'Electrical faults, batteries and air conditioning. I bring my own scanner.', ['Hyundai', 'Kia'], { Electrical: 4, 'Air conditioning': 4, 'General repairs': 3 }, [['diploma', 'ND Automobile Engineering', 'Sample Polytechnic', 2018]], 4],
    ['Bright Car Clinic', 'Lekki', 9, 'Body work and paint for all makes.', ['Lexus', 'Mercedes-Benz'], { 'Body and paint': 0, 'General repairs': 0 }, [['degree', 'BEng Mechanical Engineering', 'Sample University', 2016]], 0]];
  for (const [i, [w, a, years, about, brands, tests, quals, ref]] of people.entries()) {
    const c = COUNTRIES.NG.areas.find(x => x[0] === a), id = await user('mechanic', w.split(' ')[0] + ' Sample', '+234100000001' + i), marks = {};
    await run("INSERT INTO mechanics(user_id,status,workshop,area,lat,lng,years,about,brands,refs,submitted) VALUES(?,'pending',?,?,?,?,?,?,?,?,?)", id, w, a, c[1] + .004, c[2] + .004, years, about, JSON.stringify(brands), refs, Date.now());
    for (const k in tests) await run('INSERT INTO skills(user_id,skill,own,years) VALUES(?,?,?,?)', id, k, 2, years);
    for (const q of quals) marks[await add('INSERT INTO qualifications(user_id,kind,title,school,year) VALUES(?,?,?,?,?)', id, ...q)] = true;
    if (ref) { await review({ id: admin }, { id, decision: 'verify', checks: { identity: true, workshop: true, references: true }, refScore: ref, skills: tests, quals: marks }); await run('UPDATE mechanics SET available=1 WHERE user_id=?', id); }
  }
}
else await run("UPDATE users SET pass=? WHERE phone LIKE '+2341000000___' AND name LIKE '% Sample' OR role='admin'", await hashPass('mechswift-demo')); // older sample data had another password
console.log(`Sample accounts, all with the password mechswift-demo:
  Car owner           01000000001
  Emeka Auto Works    01000000010
  Tunde Motors        01000000011
  Bright Car Clinic   01000000012  (waiting to be checked)
  Admin               01000000009
Open the owner in one browser window and a mechanic in a private window.`);
await import('../server.js');
