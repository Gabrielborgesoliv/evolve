// Barra superior e menu lateral. Ficam fora de #app para não serem redesenhados.
import { icon } from './icones.js';

let bar, drawer, scrim, button, watcher, opened = false;
const content = () => document.getElementById('app');

export function setup(pages, brand, onSelect) {
  const root = document.getElementById('chrome');
  root.innerHTML = `<header id="bar"><button id="menu-btn" aria-label="Abrir menu" aria-expanded="false" aria-controls="drawer"><span></span><span></span><span></span></button>${brand}<span id="where"></span></header>
    <div id="scrim"></div>
    <nav id="drawer" aria-label="Principal">${pages.map(([p, n]) => `<button data-v="${p}">${icon(p)}<span>${n}</span></button>`).join('')}<p id="who"></p></nav>`;
  [bar, scrim, drawer] = root.children; button = bar.firstElementChild;
  button.addEventListener('click', () => toggle(!opened));
  scrim.addEventListener('click', () => toggle(false));
  drawer.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) { toggle(false); onSelect(b.dataset.v); } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && opened) toggle(false); });
}

export function toggle(open) {
  if (open === opened) return;
  opened = open;
  document.body.classList.toggle('menu-open', open);
  button.setAttribute('aria-expanded', open);
  button.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  content().inert = open;
  // No Android, o gesto de voltar fecha o menu em vez de trocar de tela.
  if (open && window.CloseWatcher) { watcher = new CloseWatcher(); watcher.onclose = () => toggle(false); }
  else if (!open) { watcher?.destroy(); watcher = null; }
  if (open) drawer.querySelector('.on')?.focus({ preventScroll: true });
  else if (drawer.contains(document.activeElement)) button.focus({ preventScroll: true });
}

export function update(page, visible, label, who) {
  document.body.classList.toggle('has-bar', visible);
  if (!visible) { toggle(false); return; }
  bar.querySelector('#where').textContent = label;
  drawer.querySelector('#who').textContent = who;
  for (const b of drawer.querySelectorAll('button')) {
    const on = b.dataset.v === page;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
}

// Mensagens não lidas: número no item Chat e um ponto no botão do menu.
export function badge(n) {
  button.classList.toggle('has-news', n > 0);
  const item = drawer.querySelector('[data-v=chat]');
  let tag = item.querySelector('.count');
  if (!n) { tag?.remove(); return; }
  if (!tag) { tag = document.createElement('span'); tag.className = 'count'; item.append(tag); }
  tag.textContent = n > 99 ? '99+' : n;
}
