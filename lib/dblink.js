// Turns the database settings into one address, and explains a refused password in plain words without ever showing it.
const plain = s => { try { return decodeURIComponent(s); } catch { return s; } };
const PLACEHOLDER = /^\[?your[-_ ](database[-_ ])?password\]?$/i;

/** link is DATABASE_URL. password is DATABASE_PASSWORD, which may hold any symbols and wins over the one in the address. */
export function dbLink(link, password) {
  let u; const own = password?.trim();
  // The address may be pasted with [YOUR-PASSWORD] still in it when the password has its own setting.
  try { u = new URL(link.trim()); } catch { throw Error('DATABASE_URL is not a valid address. Copy it again from Supabase, and put the password in DATABASE_PASSWORD.'); }
  u.password = encodeURIComponent(own || plain(u.password).trim()); // a stray space around it is a pasting slip
  if (PLACEHOLDER.test(plain(u.password))) throw Error('The database password is missing. Put it in DATABASE_PASSWORD.');
  u.searchParams.delete('sslmode'); return u;
}
export function whyRefused(u, password) {
  const p = plain(u.password), from = password?.trim() ? 'DATABASE_PASSWORD' : 'DATABASE_URL';
  const tip = !p ? 'It is empty.' : /^\[.*\]$/.test(p) ? 'It starts and ends with square brackets. Remove them.' : /^(["']).*\1$/.test(p) ? 'It has quotation marks around it. Remove them.' : /\s/.test(p) ? 'It has a space in it.' : 'If you have just changed it, wait two minutes and deploy again. If not, set a new one in Supabase.';
  return `The database refused the password in ${from}. ${tip}`;
}
