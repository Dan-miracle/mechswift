// Starts the app on separate sample data (data-demo). Never use this on a public server: the passwords are known.
if (process.env.NODE_ENV === 'production') { console.error('The demo cannot run in production.'); process.exit(1); }
process.env.DATA_DIR = 'data-demo';
const { get, run } = await import('../lib/db.js'), { hashPass } = await import('../lib/auth.js'), { COUNTRIES } = await import('../lib/config.js');
if (!get('SELECT 1 FROM users')) {
  const pass = await hashPass('garavo-demo'), add = (role, name, phone) => Number(run('INSERT INTO users(role,name,phone,pass,country,created) VALUES(?,?,?,?,?,?)', role, name, phone, pass, 'NG', Date.now()).lastInsertRowid);
  add('admin', 'Admin', '+2341000000009');
  const o = add('owner', 'Ada Sample', '+2341000000001'); run("INSERT INTO cars(user_id,brand,model,type,year,colour,plate,vin) VALUES(?,'Toyota','Corolla','s',2012,'Silver','','')", o);
  [['Emeka Auto Works', 'Yaba', 'verified'], ['Tunde Motors', 'Surulere', 'verified'], ['Bright Car Clinic', 'Lekki', 'pending']].forEach(([w, a, s], i) => {
    const c = COUNTRIES.NG.areas.find(x => x[0] === a);
    run('INSERT INTO mechanics VALUES(?,?,?,?,?,?,?,?,?,?)', add('mechanic', w.split(' ')[0] + ' Sample', '+234100000001' + i), w, a, c[1] + .004, c[2] + .004, '["General repairs","Brakes"]', 5 + i, 'Sample reference one, sample reference two', s, s === 'verified' ? 1 : 0);
  });
}
console.log(`Sample accounts, all with the password garavo-demo:
  Car owner           01000000001
  Emeka Auto Works    01000000010
  Tunde Motors        01000000011
  Admin               01000000009
Open the owner in one browser window and a mechanic in a private window.`);
await import('../server.js');
