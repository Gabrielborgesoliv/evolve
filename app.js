// Ações e eventos do Evolua.
import * as L from './logica.js';
import * as D from './dados.js';
import * as T from './telas.js';
import { S, today } from './estado.js';
import { ask, choose } from './janela.js';
import { icon } from './icones.js';
import * as PWA from './pwa.js';
import * as R from './lembretes.js';
import * as M from './menu.js';
import { progress } from './progresso.js';
import { settings, remindDetail } from './ajustes.js';
import { welcome } from './boasvindas.js';
import * as C from './social.js';
import { chat, messagesHtml, extraHtml, friendsList, fireHtml } from './chat.js';

const $app = document.getElementById('app');
let busy = false, loading = false, seq = 0, lastToday = today(), rendered = lastToday;
const { q } = D;

const NAV = [['home','Início'],['daily','Diários'],['weekly','Semana'],['progress','Progresso'],['chat','Chat'],['settings','Ajustes']];
const previous = {};
let shownView = '', justDone = null, justUndone = null, flash = null, noticeTimer;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || S.data?.prefs.motion === false;
// A marca fica só enquanto a aba ou o app estiver aberto: fechou, as boas-vindas voltam.
const OPENED = 'evolua-aberto';
const opened = () => { try { return sessionStorage.getItem(OPENED) === '1'; } catch { return false; } };
const remember = () => { try { sessionStorage.setItem(OPENED, '1'); } catch {} };
const wait = ms => new Promise(r => setTimeout(r, still() ? 0 : ms));
M.setup(NAV, T.brand, page => { actions.nav(page); render(); });
function render() {
  rendered = today();
  applyTheme();
  const view = !S.user || S.recovering ? 'auth' : !S.data ? 'load' : S.welcome ? 'welcome' : S.form ? 'form' : S.page;
  // A animação de entrada só acontece ao trocar de tela, não a cada salvamento.
  // Trocar de aba dentro do Progresso também conta como uma tela nova.
  const key = view === 'progress' ? view + S.tab : view === 'settings' ? view + S.sub : view === 'chat' ? view + C.social.with : view;
  const fresh = key !== shownView;
  $app.classList.toggle('enter', fresh); shownView = key;
  if (fresh) for (const k in previous) delete previous[k];
  const inside = !['auth', 'load', 'welcome'].includes(view);
  M.update(S.page, inside, inside ? NAV.find(([p]) => p === S.page)[1] : '', inside ? (C.isAlias(S.user.email) ? '@' + (C.social.me?.username || S.user.email.split('@')[0]) : S.user.email) : '');
  M.badge(inside ? C.unread() : 0);
  if (view === 'auth') $app.innerHTML = T.authView();
  else if (view === 'load') $app.innerHTML = loading || busy ? T.loadingView() : `${T.errBox()}<button data-a="retry" class="pri wide">Tentar carregar de novo</button>`;
  else if (view === 'welcome') $app.innerHTML = welcome();
  else {
    const views = { home: T.home, daily: () => T.list('daily'), weekly: () => T.list('weekly'), progress, settings, chat };
    $app.innerHTML = T.errBox() + (S.form ? T.goalForm() : views[S.page]());
  }
  animate();
  if (view === 'chat' && C.social.with) { fitComposer(); toBottom(); }
  // As barras do celular acompanham o verde das boas-vindas.
  if (view === 'welcome') document.querySelector('meta[name=theme-color]').content = '#2F5540';
  if (view === 'settings') R.refresh().then(updateReminders, () => {});
  clearTimeout(noticeTimer);
  if (S.notice) noticeTimer = setTimeout(() => { S.notice = ''; $app.querySelector('.ok')?.remove(); }, 5000);
}
// Barras e anéis crescem até o valor; numa tela nova partem do zero.
function animate() {
  for (const el of $app.querySelectorAll('[data-anim]')) {
    const key = el.dataset.anim, next = el.style.getPropertyValue('--v'), before = previous[key] ?? '0';
    previous[key] = next;
    if (before === next || still()) continue;
    el.style.setProperty('--v', before); el.getBoundingClientRect(); el.style.setProperty('--v', next);
  }
  if ($app.classList.contains('enter') && !still()) for (const el of $app.querySelectorAll('[data-count]')) countUp(el, Number(el.dataset.count));
  const card = id => id && $app.querySelector(`.goal[data-id="${id}"]`);
  card(justDone)?.classList.add('just-done'); card(justUndone)?.classList.add('just-undone'); card(flash)?.classList.add('flash');
  justDone = justUndone = flash = null;
}
function countUp(el, end) {
  const start = performance.now();
  const step = now => { const k = Math.min(1, (now - start) / 300); el.textContent = Math.round(end * k) + '%'; if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function applyTheme() {
  if (!S.data?.prefs) return;
  const theme = S.data.prefs.theme || 'auto', root = document.documentElement;
  const { textSize, motion } = S.data.prefs;
  if (theme === 'auto') delete root.dataset.theme; else root.dataset.theme = theme;
  if (textSize === 'large') root.dataset.text = 'large'; else delete root.dataset.text;
  if (motion === false) root.dataset.motion = 'off'; else delete root.dataset.motion;
  try { localStorage.setItem('evolve-tema', theme); localStorage.setItem('evolua-texto', textSize || 'normal'); localStorage.setItem('evolua-movimento', motion === false ? 'off' : 'on'); } catch {}
  paintBars();
}
// Barras do celular acompanham o tema do app (definido no index.html).
const paintBars = () => window.paintBars?.();

// Atualiza só as tabelas pedidas. Respostas antigas não sobrescrevem as novas.
async function load(tables = D.ALL) {
  const mine = ++seq, uid = S.user?.id;
  const part = await D.fetchTables(S.data ? tables : D.ALL);
  if (mine !== seq || uid !== S.user?.id) return;
  S.data = { ...S.data, ...part };
}
async function loadSlice(i) {
  const rows = await D.fetchSlice(i.id, i.period);
  seq++;
  S.data = { ...S.data, checkins: [...S.data.checkins.filter(c => !(c.goal_id === i.id && c.period === i.period)), ...rows] };
}
let pressed = null;
function lock(on) { $app.inert = on; $app.setAttribute('aria-busy', on); pressed?.classList.toggle('loading', on); if (!on) pressed = null; }
// Toda ação passa por aqui: trava toque duplo, salva, atualiza e mostra erros.
async function act(fn, after = () => load()) {
  if (busy) return; busy = true; S.error = S.notice = ''; lock(true);
  try { await fn(); } catch (e) { S.error = D.friendly(e); }
  try { if (S.user) await (S.data ? after() : load()); } catch (e) { S.error = D.friendly(e); }
  busy = false; lock(false); render();
}
const only = (...tables) => () => load(tables);

const versionOf = i => ({ valid_from: i.period, active: true, title: i.title, description: i.description,
  at_time: i.at_time || null, duration_min: i.duration_min || null, target: i.target, repeats: i.repeats,
  days: i.days, deadline: i.deadline || null });
const save = (id, scope, v) => q(D.sb.rpc('save_goal', { p_id: id, p_scope: scope, p: v }));
const goalTables = only('goals', 'goal_versions');
const blocked = i => { if (L.canMark(S.data, i, today())) return false; S.error = 'Este objetivo não pode ser marcado neste dia.'; render(); return true; };
const checkin = (i, extra = {}) => blocked(i) || act(() => q(D.sb.from('checkins').insert({ goal_id: i.id, period: i.period,
  n: Math.max(0, ...S.data.checkins.filter(c => c.goal_id === i.id && c.period === i.period).map(c => c.n)) + 1, ...extra })), async () => { await loadSlice(i); justDone = i.id; if (S.data.prefs.vibrate) navigator.vibrate?.(35); });

function openForm(form) { S.form = { ...form, kind: form.kind || L.kindOf(form) }; history.pushState({ page: S.page, form: 1 }, ''); scrollTo(0, 0); }
function go(page, date) { history.pushState({ page }, ''); S.page = page; S.date = date; S.form = null; S.sub = null; C.social.with = null; S.error = S.notice = ''; scrollTo(0, 0); }
const actions = {
  begin: () => { remember(); S.welcome = false; history.replaceState({ page: S.page }, ''); scrollTo(0, 0); },
  sub: v => { history.pushState({ page: 'settings', sub: v }, ''); S.sub = v; S.error = S.notice = ''; scrollTo(0, 0); },
  back: () => history.back(),
  update: () => location.reload(),
  ptab: v => { S.tab = v; scrollTo(0, 0); },
  range: v => S.range = v,
  compare: v => S.compare = v,
  day: v => S.date = v,
  month: v => { const d = L.toDate((S.month || today().slice(0, 7)) + '-01'); d.setMonth(d.getMonth() + Number(v)); S.month = L.iso(d).slice(0, 7); },
  remind: () => { const time = document.getElementById('remind-time').value;
    if (!time) { S.error = 'Escolha o horário do lembrete.'; render(); return; }
    act(async () => { await R.enable(S.user.id, time); S.notice = 'Lembretes ligados.'; }, async () => {}); },
  remindoff: () => act(async () => { await R.disable(); S.notice = 'Lembretes desligados neste aparelho.'; }, async () => {}),
  remindtest: () => act(async () => { await R.test(); S.notice = 'Teste enviado. A notificação chega em alguns segundos.'; }, async () => {}),
  nav: v => { if (v !== S.page || S.form || S.sub || C.social.with) go(v, today()); else { S.date = today(); S.error = S.notice = ''; }
    if (v === 'chat') syncSocial(true); },
  profile: () => { go('settings', today()); actions.sub('profile'); },
  talk: v => { history.pushState({ page: 'chat', with: v }, ''); openTalk(v); S.error = S.notice = ''; pollMessages(); },
  msg: v => messageMenu(Number(v)),
  unsent: async v => {
    const p = C.social.pending.find(x => x.key === Number(v));
    if (!p?.failed) return;
    const what = await choose({ title: p.failed, options: [['retry', 'Tentar de novo', 'pri'], ['drop', 'Descartar', 'danger']] });
    if (what === 'retry') C.retry(p.key, paint);
    if (what === 'drop') { C.discard(p.key); paint(); }
  },
  stickers: () => { C.social.panel = !C.social.panel; C.social.removing = false; stopEditing(); paint();
    if (C.social.panel) chatTask(C.loadStickers); },
  delstickers: () => { C.social.removing = !C.social.removing; paint(); },
  usesticker: v => {
    if (C.social.removing) return chatTask(() => C.deleteSticker(v));
    C.social.panel = false; C.post(C.social.with, { kind: 'sticker', media: v }, sent);
  },
  canceledit: () => { stopEditing(); paint(); },
  leave: () => history.back(),
  reload: () => syncSocial(true),
  copyme: () => navigator.clipboard.writeText('@' + C.social.me.username).then(() => { S.notice = '@ copiado.'; render(); }, () => {}),
  nophoto: () => social(async () => { await C.saveProfile({ p_avatar: '' }); S.notice = 'Foto removida.'; }),
  friend: async (v, _, __, el) => {
    const id = el?.dataset.friend, p = C.social.people.find(x => x.id === id);
    const risky = (v === 'block') || (v === 'remove' && p.status === 'friend');
    if (risky && !await ask({ title: v === 'block' ? 'Bloquear?' : 'Remover amigo?', danger: true, ok: v === 'block' ? 'Bloquear' : 'Remover',
      text: v === 'block' ? `@${p.username} não vai poder te mandar mensagens nem pedidos.` : `Você e @${p.username} não vão poder conversar até serem amigos de novo.` })) return;
    social(async () => { await C.act(id, v); if (risky) { openTalk(null); history.replaceState({ page: 'chat' }, ''); } await C.refresh(); });
  },
  move: v => S.date = L.addDays(S.date, Number(v) * (S.page === 'weekly' ? 7 : 1)),
  today: () => S.date = today(),
  open: d => go('daily', d),
  week: d => go('weekly', d),
  new: scope => { const base = S.page === scope && L.periodOf(scope, S.date) >= L.periodOf(scope, today()) ? S.date : today();
    openForm({ scope, period: L.periodOf(scope, base), kind: 'simple', target: 1, repeats: true, days: [], description: '' }); },
  cancel: () => history.back(),
  install: () => PWA.install().then(updateInstall),
  retry: () => act(async () => { await load(); enter(); }, async () => {}),
  edit: (_, i) => openForm({ ...i }),
  del: async (_, i, __, el) => {
    if (!await ask({ title: 'Excluir objetivo?', text: `"${i.title}" sai deste período em diante. Os períodos anteriores são mantidos.`, ok: 'Excluir', danger: true })) return;
    el.classList.add('leaving'); await wait(220);
    await act(() => save(i.id, i.scope, { ...versionOf(i), active: false }), goalTables);
  },
  plus: (_, i) => checkin(i),
  time: (_, i, __, el) => { const minutes = Number(el.querySelector('[name=minutes]').value);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) { S.error = 'Digite os minutos feitos (de 1 a 1440).'; return; }
    checkin(i, { minutes }); },
  minus: (_, i) => blocked(i) || act(() => {
    const n = Math.max(...S.data.checkins.filter(c => c.goal_id === i.id && c.period === i.period).map(c => c.n));
    return q(D.sb.from('checkins').delete().eq('goal_id', i.id).eq('period', i.period).eq('n', n)); }, async () => { await loadSlice(i); justUndone = i.id; }),
  up: (_, i) => reorder(i, -1), down: (_, i) => reorder(i, 1),
  logout: () => act(async () => { await R.disable().catch(() => {}); const r = await D.sb.auth.signOut(); if (r.error) throw r.error; clearUser(); }),
  delaccount: async () => {
    const typed = await ask({ title: 'Excluir sua conta?', text: 'Isto apaga a conta e TODOS os dados, sem volta. Para confirmar, digite EXCLUIR.', ok: 'Excluir conta', danger: true, input: { label: 'Digite EXCLUIR' } });
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== 'EXCLUIR') { S.error = 'Conta não excluída: a palavra não confere.'; render(); return; }
    act(async () => { await R.disable().catch(() => {}); await q(D.sb.rpc('delete_account')); await D.sb.auth.signOut({ scope: 'local' }); clearUser(); S.notice = 'Conta excluída.'; });
  },
  signup: () => { history.pushState({ auth: 'up' }, ''); S.signup = true; S.error = S.notice = ''; },
  signin: () => history.back(),
};
const clearUser = () => { C.reset(); S.user = S.data = S.form = S.sub = null; S.welcome = false; S.page = 'home'; S.tab = 'summary'; };
function reorder(item, dir) {
  const items = T.visible(T.listed(item.scope, item.period));
  const other = items[items.findIndex(i => i.id === item.id) + dir];
  if (other) act(() => q(D.sb.rpc('swap_goals', { a: item.id, b: other.id })), only('goals'));
}

$app.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const el = b.closest('[data-friend]') || b.closest('[data-id]');
  const item = el?.dataset.s ? (el.dataset.o ? L.otherDays(S.data, el.dataset.p) : L.itemsFor(S.data, el.dataset.s, el.dataset.p)).find(i => i.id === el.dataset.id) : null;
  b.closest('details.menu')?.removeAttribute('open');
  const name = b.dataset.a;
  pressed = name === 'nav' ? null : b;
  actions[name](b.dataset.v, item, el?.dataset.id, el);
  // Só redesenha em ações de navegação; as demais redesenham ao terminar de salvar.
  if (!busy && ['nav', 'begin', 'signup', 'signin', 'sub', 'profile', 'talk', 'ptab', 'range', 'compare', 'day', 'move', 'month', 'today', 'open', 'week', 'new', 'edit', 'time'].includes(name)) render();
});
// Menus: um aberto por vez, fecham ao tocar fora, e abrem para cima perto do rodapé.
document.addEventListener('click', e => {
  for (const m of $app.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false;
});
$app.addEventListener('toggle', e => {
  const m = e.target;
  if (m.matches?.('details.menu') && m.open) { m.classList.remove('above'); m.classList.toggle('above', m.lastElementChild.getBoundingClientRect().bottom > innerHeight - 90); }
}, true);
addEventListener('keydown', e => { if (e.key === 'Escape') for (const m of $app.querySelectorAll('details.menu[open]')) { m.open = false; m.querySelector('summary').focus(); } });
$app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.name === 'minutes') e.target.nextElementSibling.click(); });
$app.addEventListener('input', e => clearError(e.target));

// Validação com a mensagem junto do campo.
function clearError(field) {
  if (field.getAttribute?.('aria-invalid') !== 'true') return;
  field.removeAttribute('aria-invalid'); field.removeAttribute('aria-describedby');
  field.parentElement.querySelector('.field-err')?.remove();
}
function invalid(form, name, message) {
  const field = form.elements[name]; clearError(field);
  field.setAttribute('aria-invalid', 'true'); field.setAttribute('aria-describedby', 'erro-' + name);
  field.insertAdjacentHTML('afterend', `<span class="field-err" id="erro-${name}" role="alert"></span>`);
  field.nextElementSibling.textContent = message; field.focus();
  return false;
}
function valid(form, kind, v) {
  if (kind === 'login') {
    if (!C.isEmail(v.user) && !C.validName(v.user)) return invalid(form, 'user', 'Digite seu nome de usuário.');
    if (!v.password) return invalid(form, 'password', 'Digite sua senha.');
  }
  if (kind === 'signup') {
    if (!C.validName(v.user)) return invalid(form, 'user', 'Use de 3 a 20 letras sem acento, números, ponto ou _.');
    if (C.RESERVED.includes(C.cleanName(v.user))) return invalid(form, 'user', 'Esse nome é reservado.');
  }
  if ((kind === 'signup' || kind === 'newpass') && v.password.length < 8) return invalid(form, 'password', 'A senha precisa ter pelo menos 8 caracteres.');
  if (kind === 'signup' && v.password !== v.repeat) return invalid(form, 'repeat', 'As duas senhas estão diferentes.');
  if (kind === 'username' && !/^@?[A-Za-z0-9_.]{3,20}$/.test(v.username.trim())) return invalid(form, 'username', 'De 3 a 20 letras sem acento, números, ponto ou _.');
  if (kind === 'friend' && !v.username.replace('@', '').trim()) return invalid(form, 'username', 'Digite o @ da pessoa.');
  if (kind === 'goal') {
    const whole = (x, min, max) => Number.isInteger(Number(x)) && Number(x) >= min && Number(x) <= max;
    if (!v.title.trim()) return invalid(form, 'title', 'Dê um nome ao objetivo.');
    if (v.kind === 'quantity' && !whole(v.target, 2, 100)) return invalid(form, 'target', 'Use um número de 2 a 100.');
    if (v.kind === 'duration' && !whole(v.duration_min, 1, 1440)) return invalid(form, 'duration_min', 'Use de 1 a 1440 minutos.');
    if (v.deadline && (v.deadline < S.form.period || v.deadline > L.addDays(S.form.period, 6))) return invalid(form, 'deadline', 'O prazo precisa estar dentro da semana.');
  }
  return true;
}
$app.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'days') document.getElementById('days-hint').textContent = T.daysHint(S.form.scope, new FormData(t.form).getAll('days').map(Number));
  if (t.dataset.c === 'photo' && t.files[0]) { const file = t.files[0]; social(async () => { await C.saveProfile({ p_avatar: await C.shrink(file) }); S.notice = 'Foto atualizada.'; }); }
  if (t.dataset.c === 'chatimg' && t.files[0]) { const file = t.files[0], to = C.social.with; t.value = '';
    chatTask(async () => C.post(to, { kind: 'image', data: await C.photo(file) }, sent)); }
  if (t.dataset.c === 'sticker' && t.files[0]) { const file = t.files[0]; t.value = '';
    ask({ title: 'Nova figurinha', text: 'Quer escrever algo nela? Pode deixar em branco.', ok: 'Criar', input: { label: 'Texto da figurinha', max: 30 } })
      .then(text => text !== null && chatTask(async () => C.createSticker(await C.sticker(file, text)))); }
  if (t.dataset.c === 'date' && t.value) { S.date = t.value; render(); }
  // Mostra só os campos do tipo escolhido, sem apagar o que já foi digitado.
  if (t.dataset.c === 'kind') for (const el of t.form.querySelectorAll('[data-k]')) el.hidden = el.dataset.k !== t.value;
  if (t.form?.dataset.f === 'prefs') savePrefs(t.form);
});
// Salva sem travar nem redesenhar a tela, para nenhum toque se perder.
let prefsQueue = Promise.resolve();
function savePrefs(form) {
  const prefs = { ...S.data.prefs }, user_id = S.user.id;
  for (const el of form.elements) {
    if (!el.name || (el.type === 'radio' && !el.checked)) continue;
    prefs[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  const status = (text, done) => { const el = document.getElementById('prefs-status'); if (!el) return;
    el.textContent = text; el.classList.remove('saved'); if (done) { el.getBoundingClientRect(); el.classList.add('saved'); } };
  const renamed = prefs.name !== (S.data.prefs.name || '');
  S.data = { ...S.data, prefs }; seq++; applyTheme(); status('Salvando…');
  if (renamed && C.social.me) C.saveProfile({ p_name: prefs.name }).catch(() => {});
  prefsQueue = prefsQueue.then(() => q(D.sb.from('preferences').upsert({ user_id, data: prefs })))
    .then(() => status('Preferências salvas.', true))
    .catch(e => { S.error = D.friendly(e); status(S.error); });
}
$app.addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target), v = Object.fromEntries(fd), kind = e.target.dataset.f;
  if (kind === 'message') return sendMessage(e.target);
  if (kind !== 'prefs' && !valid(e.target, kind, v)) return;
  pressed = e.submitter || e.target.querySelector('button.pri');
  if (kind === 'login' || kind === 'signup') act(async () => {
    S.email = v.user.trim();
    const up = kind === 'signup', cred = { email: up ? C.cleanName(v.user) + C.DOMAIN : C.loginEmail(v.user), password: v.password };
    let r;
    try { r = await q(up ? D.sb.auth.signUp(cred) : D.sb.auth.signInWithPassword(cred)); }
    catch (e) {
      if (/already registered|Database error saving/i.test(e.message)) throw new Error('Esse nome de usuário já está em uso.');
      if (/Invalid login/i.test(e.message)) throw new Error('Usuário ou senha incorretos.');
      if (/email.*invalid|not confirmed|confirmation (e?-?mail)/i.test(e.message)) throw new Error(`O Supabase recusou o cadastro (${e.message}). Confira se "Confirm email" está desligado.`);
      throw e;
    }
    if (!r.session) throw new Error('A conta não entrou direto. Desligue "Confirm email" no Supabase.');
    S.user = r.session.user; S.signup = false;
    if (up) history.replaceState(null, '');
    await load(); enter();
  }, async () => {});
  if (kind === 'username') social(async () => { await C.saveProfile({ p_username: v.username });
    if (C.isAlias(S.user.email)) { const r = await D.sb.auth.refreshSession?.(); if (r?.data?.session) S.user = r.data.session.user; }
    S.notice = 'Nome de usuário salvo.'; });
  if (kind === 'friend') social(async () => {
    const result = await C.request(v.username); await C.refresh();
    S.notice = result === 'accepted' ? 'Vocês agora são amigos.' : 'Pedido enviado.';
  });
  if (kind === 'newpass') act(async () => { await q(D.sb.auth.updateUser({ password: v.password })); S.recovering = false; S.notice = 'Senha alterada.'; });
  if (kind === 'prefs') savePrefs(e.target);
  if (kind === 'goal') {
    const f = S.form;
    const next = { ...f, ...v, title: v.title.trim(), 
      target: v.kind === 'quantity' ? Number(v.target) : 1,
      // Objetivo antigo de quantidade mantém a duração informativa que já tinha.
      duration_min: v.kind === 'duration' ? Number(v.duration_min) : v.kind === 'quantity' && L.kindOf(f) === 'quantity' ? f.duration_min || null : null,
      repeats: true, days: fd.getAll('days').map(Number), deadline: v.deadline || null };
    // Guarda o que foi digitado caso o salvamento falhe.
    S.form = next;
    const store = () => act(async () => {
      flash = await save(f.id ?? null, f.scope, versionOf(next)); S.form = null;
      history.back();
      S.notice = f.scope === 'daily' && next.days.length && !next.days.includes(L.toDate(f.period).getDay())
        ? `Salvo. Programado para: ${T.dayList(next.days)}.` : 'Objetivo salvo.';
    }, goalTables);
    // Evita criar o mesmo objetivo duas vezes sem querer.
    const same = T.listed(f.scope, f.period).concat(f.scope === 'daily' ? L.otherDays(S.data, f.period) : [])
      .some(i => i.id !== f.id && i.title.trim().toLowerCase() === next.title.toLowerCase());
    if (!same) store();
    else if (!busy && !document.querySelector('dialog[open]'))
      ask({ title: 'Objetivo repetido', text: `Já existe um objetivo chamado "${next.title}". Salvar mesmo assim?`, ok: 'Salvar' }).then(yes => yes && store());
  }
});

// ===== Chat =====
// Ações do perfil e de amizade: travam o botão e mostram o erro do banco.
function social(fn) { return act(async () => { try { await fn(); } catch (e) { throw new Error(C.friendly(e)); } }, async () => {}); }
const toBottom = () => scrollTo(0, document.documentElement.scrollHeight);
let syncing = false, again = false;
// Atualiza amigos e avisos sem apagar o que está sendo digitado.
async function syncSocial(redraw) {
  if (syncing) { again = true; return; }
  if (!S.user || !S.data || document.hidden) return;
  syncing = true;
  const uid = S.user.id;
  try {
    const changed = await C.refresh();
    if (uid !== S.user?.id) { C.reset(); return; }
    M.badge(C.unread());
    // Quem já tinha nome nas preferências passa a aparecer com ele para os amigos.
    const name = (S.data.prefs.name || '').slice(0, 40);
    if (C.social.me && C.social.me.name !== name) await C.saveProfile({ p_name: name }).catch(() => {});
    if ((!changed && !redraw) || busy || S.welcome || S.form) return;
    const list = document.getElementById('people'), flame = document.getElementById('talk-fire');
    if (flame) flame.innerHTML = fireHtml();
    if (list && !C.social.error) { if (!list.querySelector('details[open]')) list.innerHTML = friendsList(); }
    else if (!C.social.with && ['home', 'chat', 'settings'].includes(S.page) && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input,textarea,select')) render();
    // Removido ou bloqueado enquanto a conversa estava aberta.
    else if (C.social.with && !C.social.people.some(p => p.id === C.social.with && p.status === 'friend')) { openTalk(null); history.replaceState({ page: 'chat' }, ''); render(); }
    C.listen(() => { pollMessages(); syncSocial(); });
  } finally { syncing = false; if (again) { again = false; setTimeout(syncSocial, 300); } }
}
function openTalk(id) {
  if (C.social.with !== id) Object.assign(C.social, { messages: [], panel: false, removing: false, editing: null });
  C.social.with = id;
}
// A caixa de mensagem fica presa embaixo; a lista reserva o espaço dela.
function fitComposer() {
  const list = document.getElementById('msgs'), box = $app.querySelector('.composer');
  if (!list || !box) return;
  list.style.paddingBottom = box.offsetHeight + 8 + 'px';
  // Ocupa a tela até embaixo, para a última mensagem ficar logo acima da caixa mesmo em conversa curta.
  list.style.minHeight = Math.max(0, innerHeight - list.offsetTop) + 'px';
}
// O teclado abrindo ou fechando muda o tamanho da tela.
addEventListener('resize', () => { fitComposer(); if (document.activeElement?.matches('.composer textarea')) toBottom(); });
const atEnd = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 160;
// Atualiza só a conversa, sem apagar o que está sendo digitado.
function paint() {
  const list = document.getElementById('msgs'), extra = document.getElementById('extra');
  if (!list || !extra) return;
  const end = atEnd();
  const html = messagesHtml();
  if (list.dataset.html !== html) { list.innerHTML = html; list.dataset.html = html; }
  const top = extra.querySelector('.sticker-grid')?.scrollTop;
  extra.innerHTML = extraHtml();
  if (top) extra.querySelector('.sticker-grid').scrollTop = top;
  fitComposer();
  if (end) toBottom();
}
const sent = () => { paint(); toBottom(); };
function chatError(e) {
  S.error = e.message && !/Failed to fetch/.test(e.message) ? C.friendly(e) : D.friendly(e);
  $app.querySelector('.err')?.remove(); $app.insertAdjacentHTML('afterbegin', T.errBox()); S.error = '';
  scrollTo(0, 0);
}
const chatTask = async fn => { try { $app.querySelector('.err')?.remove(); await fn(); paint(); } catch (e) { chatError(e); } };
let polling = false, pollAgain = false;
async function pollMessages() {
  const id = C.social.with;
  if (!id || S.page !== 'chat' || document.hidden || !S.user) return;
  if (polling) { pollAgain = true; return; }
  polling = true;
  try {
    const changed = await C.loadMessages(id);
    if (changed) paint();
    if (await C.loadMedia(C.social.messages.map(m => m.media))) paint();
  } catch (e) { if (/precisam ser amigos/.test(C.friendly(e))) syncSocial(true); }
  finally { polling = false; if (pollAgain) { pollAgain = false; pollMessages(); } }
}
async function messageMenu(id) {
  const m = C.social.messages.find(x => x.id === id);
  if (!m || m.deleted) return;
  const options = [];
  if (m.kind === 'text') options.push(['copy', 'Copiar']);
  if (m.mine && m.kind === 'text') options.push(['edit', 'Editar']);
  if (m.kind === 'sticker' && !C.social.stickers.includes(m.media)) options.push(['save', 'Salvar figurinha']);
  if (m.mine) options.push(['delete', 'Apagar para os dois', 'danger']);
  if (!options.length && m.kind !== 'image') return;
  const what = await choose({ title: m.kind === 'image' ? 'Foto' : m.kind === 'sticker' ? 'Figurinha' : 'Mensagem', image: C.mediaOf(m.media), options });
  if (what === 'copy') navigator.clipboard.writeText(m.body).catch(() => {});
  if (what === 'save') chatTask(() => C.saveSticker(m.media));
  if (what === 'delete') chatTask(async () => { await C.deleteMessage(id); if (C.social.editing === id) stopEditing(); await C.loadMessages(C.social.with); });
  if (what === 'edit') {
    C.social.editing = id; C.social.panel = false; paint();
    const field = $app.querySelector('.composer textarea'); if (field) { field.value = m.body; field.focus(); field.dispatchEvent(new Event('input', { bubbles: true })); }
  }
}
function stopEditing() {
  if (!C.social.editing) return;
  C.social.editing = null;
  const field = $app.querySelector('.composer textarea'); if (field) { field.value = ''; field.style.height = ''; }
}
function sendMessage(form) {
  const field = form.elements.body, text = field.value.trim(), id = C.social.with, editing = C.social.editing;
  if (!text) return;
  field.value = ''; field.style.height = ''; C.social.panel = false; field.focus();
  if (!editing) return C.post(id, { body: text }, sent);
  C.social.editing = null; paint();
  chatTask(async () => {
    try { await C.editMessage(editing, text); await C.loadMessages(id); }
    catch (e) { C.social.editing = editing; field.value = text; throw e; }
  });
}
// Tocar nos botões da caixa não fecha o teclado.
$app.addEventListener('pointerdown', e => { if (e.target.closest('.composer .pri')) e.preventDefault(); });
// Imagem que terminou de carregar muda a altura da conversa.
$app.addEventListener('load', e => { if (e.target.closest?.('#msgs') && innerHeight + scrollY >= document.documentElement.scrollHeight - e.target.height - 200) toBottom(); }, true);
$app.addEventListener('input', e => { if (e.target.name === 'body') { e.target.style.height = ''; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; fitComposer(); } });
setInterval(pollMessages, 2500);
setInterval(() => syncSocial(), 12000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncSocial(); pollMessages(); } });

// Ao voltar ao app (ou virar o dia), busca os dados de outros aparelhos.
function refresh() {
  if (!S.user || !S.data || S.form || busy || document.hidden) return;
  if (today() !== lastToday) { if (S.date === lastToday) S.date = today(); lastToday = today(); }
  if (document.activeElement?.matches('input,textarea,select') || document.querySelector('dialog[open], details[open]') || [...$app.querySelectorAll('[name=minutes],[data-f=newpass] input')].some(i => i.value)) return;
  const before = JSON.stringify(S.data);
  load().then(() => { if (!S.form && !busy && (JSON.stringify(S.data) !== before || today() !== rendered)) render(); }).catch(() => {});
}
addEventListener('popstate', e => { document.querySelector('dialog[open]')?.close(); S.form = null; S.page = e.state?.page || 'home'; S.sub = e.state?.sub || null; S.signup = e.state?.auth === 'up'; S.error = ''; openTalk(e.state?.with || null); if (!S.user || S.data) render(); });
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 5 * 60000);
// Vira o dia com o app aberto.
setInterval(() => { if (today() !== rendered) refresh(); }, 60000);

// Atualiza só o bloco de instalação, sem apagar o que foi digitado em Ajustes.
function updateReminders() {
  const row = document.getElementById('remind-sub'); if (row) row.textContent = remindDetail();
  const el = document.getElementById('app-lembretes');
  // Não redesenha enquanto a pessoa escolhe o horário.
  if (el && !el.contains(document.activeElement)) el.innerHTML = T.remindersBlock();
}
function updateInstall() { const el = document.getElementById('app-install'); if (el) el.innerHTML = T.installBlock(); }
PWA.register(updateInstall);
// Voltou a internet: busca os dados.
addEventListener('online', () => { if (S.user && !S.data) act(async () => {}); else refresh(); });

// Primeira tela depois de carregar: a preferida e, se a aba era nova, as boas-vindas.
function enter() {
  if (!S.data) return;
  S.page = S.data.prefs.startPage || 'home';
  history.replaceState({ page: S.page }, '');
  S.welcome = !opened() && S.data.prefs.welcome !== false;
  if (!S.welcome) remember();
  syncSocial();
}
async function start() {
  if (/error_description|error_code/.test(location.hash)) {
    S.error = 'O link do e-mail expirou ou já foi usado. Peça um novo em "Esqueci a senha".';
    history.replaceState(null, '', location.pathname);
  }
  if (!D.configured) { $app.innerHTML = '<h1>Evolua</h1><p>Falta configurar: abra o arquivo <b>config.js</b> e cole a URL e a chave do Supabase (veja o guia).</p>'; return; }
  await D.connect();
  D.sb.auth.onAuthStateChange((event, session) => setTimeout(async () => {
    if (event === 'PASSWORD_RECOVERY') S.recovering = true;
    const next = session?.user ?? null, changed = next?.id !== S.user?.id;
    S.user = next;
    if (changed) {
      S.data = S.form = S.sub = null; S.page = 'home'; S.welcome = false; C.reset();
      if (next) { loading = true; render(); try { await load(); } catch (e) { S.error = D.friendly(e); } loading = false; enter(); }
    }
    render();
  }));
}
start().catch(() => $app.innerHTML = '<p class="err" role="alert">Não foi possível carregar. Verifique a internet e atualize a página.</p>');
