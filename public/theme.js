// Light and dark mode. Runs before the page draws, so it never flashes the wrong one.
// The choice (light, dark or auto) stays on this device. Auto follows the phone or computer.
(() => {
  const root = document.documentElement, system = matchMedia('(prefers-color-scheme:dark)');
  const read = () => { try { const v = localStorage.getItem('theme'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
  let mode = read();
  const show = () => {
    const dark = mode === 'dark' || (mode === 'auto' && system.matches); root.dataset.mode = mode; root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#070d1f' : '#0b1530');
    document.querySelectorAll('[data-theme-set]').forEach(b => { const on = b.dataset.themeSet === mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  };
  const set = v => { mode = v; try { v === 'auto' ? localStorage.removeItem('theme') : localStorage.setItem('theme', v); } catch {} show(); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-theme-set],[data-theme-flip]'); if (b) set(b.dataset.themeSet || (root.dataset.theme === 'dark' ? 'light' : 'dark')); });
  system.addEventListener('change', show); addEventListener('storage', () => { mode = read(); show(); }); document.addEventListener('DOMContentLoaded', show); show();
})();
