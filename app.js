// Ações e eventos do EVOLVE.
import * as L from './logica.js';
import * as D from './dados.js';
import * as T from './telas.js';
import { S, today } from './estado.js';

const $app = document.getElementById('app');
let busy = false, loading = false, seq = 0, lastToday = today(), rendered = lastToday;
const { q } = D;

function render() {
  rendered = today();
  if (!S.user || S.recovering) return $app.innerHTML = T.authView();
  if (!S.data) return $app.innerHTML = loading || busy ? 'Carregando…' : `${T.errBox()}<button data-a="retry" class="pri">Tentar carregar de novo</button>`;
  const views = { home: T.home, daily: () => T.list('daily'), weekly: () => T.list('weekly'), progress: T.progress, settings: T.settings };
  $app.innerHTML = T.errBox() + (S.form ? T.goalForm() : views[S.page]()) + `<nav>${[['home','Início'],['daily','Diários'],['weekly','Semana'],['progress','Progresso'],['settings','Ajustes']]
    .map(([p, n]) => `<button data-a="nav" data-v="${p}" class="${S.page === p ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
}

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
function lock(on) { $app.inert = on; $app.style.opacity = on ? .6 : 1; }
// Toda ação passa por aqui: trava toque duplo, salva, atualiza e mostra erros.
async function act(fn, after = () => load()) {
  if (busy) return; busy = true; S.error = S.notice = ''; lock(true);
  try { await fn(); } catch (e) { S.error = D.friendly(e); }
  try { if (S.user) await (S.data ? after() : load()); } catch (e) { S.error = D.friendly(e); }
  busy = false; lock(false); render();
}
const only = (...tables) => () => load(tables);

const versionOf = i => ({ valid_from: i.period, active: true, title: i.title, description: i.description,
  category_id: i.category_id, category_name: S.data.categories.find(c => c.id === i.category_id)?.name ?? null,
  at_time: i.at_time || null, duration_min: i.duration_min || null, target: i.target, repeats: i.repeats,
  days: i.days, deadline: i.deadline || null });
const save = (id, scope, v) => q(D.sb.rpc('save_goal', { p_id: id, p_scope: scope, p: v }));
const goalTables = only('goals', 'goal_versions');
const checkin = (i, extra = {}) => act(() => q(D.sb.from('checkins').insert({ goal_id: i.id, period: i.period,
  n: Math.max(0, ...S.data.checkins.filter(c => c.goal_id === i.id && c.period === i.period).map(c => c.n)) + 1, ...extra })), () => loadSlice(i));

function openForm(form) { S.form = { ...form, kind: form.kind || L.kindOf(form) }; history.pushState({ page: S.page, form: 1 }, ''); scrollTo(0, 0); }
function go(page, date) { history.pushState({ page }, ''); S.page = page; S.date = date; S.form = null; S.error = S.notice = ''; scrollTo(0, 0); }
function categoryName(raw, ignore) {
  const name = (raw || '').trim();
  if (!name) throw new Error('Dê um nome à categoria.');
  if (name.length > 40) throw new Error('O nome da categoria pode ter até 40 letras.');
  if (S.data.categories.some(c => c.id !== ignore && T.sameName(c.name, name))) throw new Error('Essa categoria já existe.');
  return name;
}

const actions = {
  nav: v => { if (v !== S.page || S.form) go(v, today()); else { S.date = today(); S.error = S.notice = ''; } },
  move: v => S.date = L.addDays(S.date, Number(v) * (S.page === 'weekly' ? 7 : 1)),
  today: () => S.date = today(),
  open: d => go('daily', d),
  week: d => go('weekly', d),
  new: scope => { const base = S.page === scope && L.periodOf(scope, S.date) >= L.periodOf(scope, today()) ? S.date : today();
    openForm({ scope, period: L.periodOf(scope, base), kind: 'simple', target: 1, repeats: false, days: [], description: '' }); },
  cancel: () => history.back(),
  retry: () => act(async () => {}),
  edit: (_, i) => openForm({ ...i }),
  del: (_, i) => confirm(`Excluir "${i.title}" deste período em diante? Os períodos anteriores são mantidos.`) && act(() => save(i.id, i.scope, { ...versionOf(i), active: false }), goalTables),
  plus: (_, i) => checkin(i),
  time: (_, i, __, el) => { const minutes = Number(el.querySelector('[name=minutes]').value);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) { S.error = 'Digite os minutos feitos (de 1 a 1440).'; return; }
    checkin(i, { minutes }); },
  minus: (_, i) => act(() => {
    const n = Math.max(...S.data.checkins.filter(c => c.goal_id === i.id && c.period === i.period).map(c => c.n));
    return q(D.sb.from('checkins').delete().eq('goal_id', i.id).eq('period', i.period).eq('n', n)); }, () => loadSlice(i)),
  up: (_, i) => reorder(i, -1), down: (_, i) => reorder(i, 1),
  copy: () => {
    const period = L.weekStart(S.date), key = i => JSON.stringify([i.title, i.description, i.category_id, i.target, i.duration_min, i.at_time]);
    const now = new Set(T.listed('weekly', period).map(key));
    const prev = T.listed('weekly', L.addDays(period, -7)).filter(i => !i.repeats && !now.has(key(i)));
    if (!prev.length) { S.error = 'Não há objetivos novos para copiar da semana anterior.'; return; }
    if (!confirm(`Copiar ${prev.length} objetivo(s) para a semana de ${period.split('-').reverse().join('/')}?\n\n${prev.map(i => '• ' + i.title).join('\n')}`)) return;
    act(async () => {
      for (const i of prev) await save(null, 'weekly', { ...versionOf(i), valid_from: period, deadline: i.deadline ? L.addDays(i.deadline, 7) : null });
      S.notice = 'Objetivos copiados.';
    }, goalTables);
  },
  suggest: () => act(() => q(D.sb.from('categories').insert(T.missingSuggested().map(name => ({ name })))), only('categories')),
  rencat: (_, __, id) => { const raw = prompt('Novo nome:', S.data.categories.find(c => c.id === id).name);
    if (raw !== null) act(async () => q(D.sb.from('categories').update({ name: categoryName(raw, id) }).eq('id', id)), only('categories')); },
  delcat: (_, __, id) => confirm('Excluir categoria? Os objetivos continuam, sem categoria.') && act(() => q(D.sb.from('categories').delete().eq('id', id)), only('categories')),
  logout: () => act(async () => { const r = await D.sb.auth.signOut(); if (r.error) throw r.error; clearUser(); }),
  delaccount: () => {
    const typed = prompt('Isto apaga sua conta e TODOS os dados, sem volta. Para confirmar, digite EXCLUIR:');
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== 'EXCLUIR') { S.error = 'Conta não excluída: a palavra não confere.'; return; }
    act(async () => { await q(D.sb.rpc('delete_account')); await D.sb.auth.signOut({ scope: 'local' }); clearUser(); S.notice = 'Conta excluída.'; });
  },
  forgot: () => { const email = prompt('Seu e-mail:')?.trim(); if (email) act(async () => {
    await q(D.sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }));
    S.notice = 'Se a conta existir, você receberá um e-mail para criar nova senha.'; }); },
};
const clearUser = () => { S.user = S.data = S.form = null; S.page = 'home'; };
function reorder(item, dir) {
  const items = T.visible(T.listed(item.scope, item.period));
  const other = items[items.findIndex(i => i.id === item.id) + dir];
  if (other) act(() => q(D.sb.rpc('swap_goals', { a: item.id, b: other.id })), only('goals'));
}

$app.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const el = b.closest('[data-id]');
  const item = el?.dataset.s ? (el.dataset.o ? L.otherDays(S.data, el.dataset.p) : L.itemsFor(S.data, el.dataset.s, el.dataset.p)).find(i => i.id === el.dataset.id) : null;
  actions[b.dataset.a](b.dataset.v, item, el?.dataset.id, el);
  if (!busy) render();
});
$app.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.c === 'date' && t.value) { S.date = t.value; render(); }
  // Mostra só os campos do tipo escolhido, sem apagar o que já foi digitado.
  if (t.dataset.c === 'kind') for (const el of t.form.querySelectorAll('[data-k]')) el.hidden = el.dataset.k !== t.value;
  if (t.form?.dataset.f === 'prefs') savePrefs(t.form);
});
// Salva sem travar nem redesenhar a tela, para nenhum toque se perder.
let prefsQueue = Promise.resolve();
function savePrefs(form) {
  const v = Object.fromEntries(new FormData(form));
  const prefs = { name: v.name.trim(), hideDone: !!v.hideDone, editPast: !!v.editPast }, user_id = S.user.id;
  const status = text => { const el = document.getElementById('prefs-status'); if (el) el.textContent = text; };
  S.data = { ...S.data, prefs }; seq++; status('Salvando…');
  prefsQueue = prefsQueue.then(() => q(D.sb.from('preferences').upsert({ user_id, data: prefs })))
    .then(() => status('Preferências salvas.'))
    .catch(e => { S.error = D.friendly(e); status(S.error); });
}
$app.addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target), v = Object.fromEntries(fd), kind = e.target.dataset.f;
  if (kind === 'login') act(async () => {
    S.email = v.email.trim();
    const cred = { email: S.email, password: v.password }, up = e.submitter?.value === 'up';
    const r = await q(up ? D.sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.href.split('#')[0] } }) : D.sb.auth.signInWithPassword(cred));
    if (up && !r.session) S.notice = 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.';
    S.user = r.session?.user ?? null;
  });
  if (kind === 'newpass') act(async () => { await q(D.sb.auth.updateUser({ password: v.password })); S.recovering = false; S.notice = 'Senha alterada.'; });
  if (kind === 'cat') act(async () => q(D.sb.from('categories').insert({ name: categoryName(v.name) })), only('categories'));
  if (kind === 'prefs') savePrefs(e.target);
  if (kind === 'goal') {
    const f = S.form;
    const next = { ...f, ...v, title: v.title.trim(), category_id: v.category_id || null,
      target: v.kind === 'quantity' ? Number(v.target) : 1,
      // Objetivo antigo de quantidade mantém a duração informativa que já tinha.
      duration_min: v.kind === 'duration' ? Number(v.duration_min) : v.kind === 'quantity' && L.kindOf(f) === 'quantity' ? f.duration_min || null : null,
      repeats: !!v.repeats, days: fd.getAll('days').map(Number), deadline: v.deadline || null };
    // Guarda o que foi digitado caso o salvamento falhe.
    S.form = next;
    act(async () => {
      if (!next.title) throw new Error('Dê um nome ao objetivo.');
      if (next.kind === 'quantity' && !(next.target >= 2 && next.target <= 100)) throw new Error('A quantidade vai de 2 a 100.');
      if (next.kind === 'duration' && !(next.duration_min >= 1 && next.duration_min <= 1440)) throw new Error('A duração vai de 1 a 1440 minutos.');
      // Dias marcados em um diário significam que ele repete nesses dias.
      if (f.scope === 'daily' && next.days.length) next.repeats = true;
      await save(f.id ?? null, f.scope, versionOf(next)); S.form = null;
      history.back();
      S.notice = f.scope === 'daily' && next.days.length && !next.days.includes(L.toDate(f.period).getDay())
        ? `Salvo. Vai aparecer em: ${next.days.map(d => T.DAYS[d]).join(', ')}.` : 'Objetivo salvo.';
    }, goalTables);
  }
});

// Ao voltar ao app (ou virar o dia), busca os dados de outros aparelhos.
function refresh() {
  if (!S.user || !S.data || S.form || busy || document.hidden) return;
  if (today() !== lastToday) { if (S.date === lastToday) S.date = today(); lastToday = today(); }
  if (document.activeElement?.matches('input,textarea,select') || [...$app.querySelectorAll('[name=minutes],[data-f=cat] input,[data-f=newpass] input')].some(i => i.value)) return;
  const before = JSON.stringify(S.data);
  load().then(() => { if (!S.form && !busy && (JSON.stringify(S.data) !== before || today() !== rendered)) render(); }).catch(() => {});
}
addEventListener('popstate', e => { S.form = null; S.page = e.state?.page || 'home'; if (S.user && S.data) render(); });
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 5 * 60000);
// Vira o dia com o app aberto.
setInterval(() => { if (today() !== rendered) refresh(); }, 60000);

async function start() {
  if (/error_description|error_code/.test(location.hash)) {
    S.error = 'O link do e-mail expirou ou já foi usado. Peça um novo em "Esqueci a senha".';
    history.replaceState(null, '', location.pathname);
  }
  if (!D.configured) { $app.innerHTML = '<h1>EVOLVE</h1><p>Falta configurar: abra o arquivo <b>config.js</b> e cole a URL e a chave do Supabase (veja o guia).</p>'; return; }
  await D.connect();
  D.sb.auth.onAuthStateChange((event, session) => setTimeout(async () => {
    if (event === 'PASSWORD_RECOVERY') S.recovering = true;
    const next = session?.user ?? null, changed = next?.id !== S.user?.id;
    S.user = next;
    if (changed) {
      S.data = S.form = null; S.page = 'home';
      if (next) { loading = true; render(); try { await load(); } catch (e) { S.error = D.friendly(e); } loading = false; }
    }
    render();
  }));
}
start().catch(() => $app.innerHTML = '<p class="err">Não foi possível carregar. Verifique a internet e o config.js, depois atualize a página.</p>');
