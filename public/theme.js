// light is the default; the choice is remembered
const root = document.documentElement;
try { root.dataset.theme = localStorage.getItem('skasc-theme') || 'light'; } catch { root.dataset.theme = 'light'; }
addEventListener('DOMContentLoaded', () => {
  const b = document.getElementById('theme'); if (!b) return;
  const icon = () => b.textContent = root.dataset.theme === 'dark' ? '☀️' : '🌙';
  b.onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('skasc-theme', root.dataset.theme); } catch {} icon(); };
  icon();
});
