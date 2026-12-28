import * as L from './logica.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const DAYS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const br = s => s.split('-').reverse().join('/');
let sb, user, data, page = 'home', date = L.iso(new Date()), form = null, error = '', notice = '', busy = false, loading = false, recovering = false, email = '', seq = 0;
let lastToday = date, rendered = date;
const today = () => L.iso(new Date());

async function q(promise) { const r = await promise; if (r.error) throw r.error; return r.data; }
// Busca em blocos: o Supabase devolve no máximo 1000 linhas por vez.
async function all(table, order) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let query = sb.from(table).select('*');
    for (const col of order) query = query.order(col);
    const part = await q(query.range(from, from + 999));
    rows.push(...part);
    if (part.length < 1000) return rows;
  }
}
async function load() {
  const mine = ++seq, uid = user?.id;
  const [goals, versions, checkins, categories, prefs] = await Promise.all([
    all('goals', ['id']), all('goal_versions', ['goal_id','valid_from']),
    all('checkins', ['goal_id','period','n']), all('categories', ['name']), all('preferences', ['user_id'])]);
  if (mine !== seq || uid !== user?.id) return;
  data = { goals, versions, checkins, categories, prefs: prefs[0]?.data || {} };
}
const friendly = e => /Failed to fetch|NetworkError/i.test(e.message) ? 'Sem conexão. Nada foi salvo; tente de novo.'
  : /Invalid login/i.test(e.message) ? 'E-mail ou senha incorretos.'
  : /already registered/i.test(e.message) ? 'Este e-mail já tem conta. Toque em Entrar.'
  : /Email not confirmed/i.test(e.message) ? 'Confirme o e-mail pelo link recebido antes de entrar.'
  : /rate limit|security purposes/i.test(e.message) ? 'Muitas tentativas. Espere alguns minutos.'
  : /different from the old/i.test(e.message) ? 'A nova senha precisa ser diferente da atual.'
  : /weak|Password should/i.test(e.message) ? 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.'
  : /Signups not allowed/i.test(e.message) ? 'A criação de novas contas está desativada.'
  : /JWT|session/i.test(e.message) ? 'Sua sessão expirou. Saia e entre novamente.'
  : e.code === '23505' ? 'Esse item já existe (talvez salvo em outro aparelho).' : e.message;
// Toda ação passa por aqui: trava toque duplo, salva, recarrega e mostra erros.
async function act(fn) {
  if (busy) return; busy = true; error = ''; notice = ''; lock(true);
  try { await fn(); } catch (e) { error = friendly(e); }
  try { if (user) await load(); } catch (e) { error = friendly(e); }
  busy = false; lock(false); render();
}
function lock(on) { $app.inert = on; $app.style.opacity = on ? .6 : 1; }

function render() {
  rendered = today();
  if (!user || recovering) return renderAuth();
  if (!data) { $app.innerHTML = loading || busy ? 'Carregando…' : `${errBox()}<button data-a="retry" class="pri">Tentar carregar de novo</button>`; return; }
  const body = form ? goalForm() : ({ home, daily: () => list('daily'), weekly: () => list('weekly'), progress, settings })[page]();
  $app.innerHTML = errBox() + body + `<nav>${[['home','Início'],['daily','Diários'],['weekly','Semana'],['progress','Progresso'],['settings','Ajustes']]
    .map(([p, n]) => `<button data-a="nav" data-v="${p}" class="${page === p ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
}
const errBox = () => (error ? `<p class="err" role="alert">${esc(error)}</p>` : '') + (notice ? `<p class="ok" role="status">${esc(notice)}</p>` : '');

function renderAuth() {
  $app.innerHTML = `<h1>EVOLVE</h1>${errBox()}` + (recovering
    ? `<form data-f="newpass"><label>Nova senha<input name="password" type="password" minlength="8" required></label><button class="pri">Salvar senha</button></form>`
    : `<form data-f="login"><label>E-mail<input name="email" type="email" value="${esc(email)}" required autocomplete="email"></label>
       <label>Senha<input name="password" type="password" minlength="8" required autocomplete="current-password"></label>
       <button class="pri" value="in">Entrar</button><button class="pri" value="up">Criar conta</button></form>
       <p><button data-a="forgot">Esqueci a senha</button></p>`);
}

const catName = i => i.period >= L.periodOf(i.scope, today())
  ? data.categories.find(c => c.id === i.category_id)?.name : i.category_name;
function card(i, manage) {
  const cur = L.periodOf(i.scope, today()), editable = manage && !i.removed && i.period >= cur;
  const canCheck = i.period <= cur && (i.period === cur || data.prefs.editPast);
  const meta = [catName(i), i.at_time && '🕒 ' + i.at_time, i.duration_min && i.duration_min + ' min',
    i.days.length && i.days.map(d => DAYS[d]).join(', '), i.deadline && 'prazo ' + br(i.deadline),
    i.deadline && !i.done && i.deadline < today() && 'ATRASADO',
    i.scope === 'weekly' && i.period === cur && i.days.includes(new Date().getDay()) && 'PARA HOJE',
    i.removed && 'excluído/alterado (mantido no histórico)'].filter(Boolean).join(' · ');
  return `<div class="card ${i.done ? 'done' : ''}" data-id="${i.id}" data-p="${i.period}" data-s="${i.scope}">
    <b>${esc(i.title)}</b> <span>${Math.min(i.count, i.target)}/${i.target}</span><br><small>${esc(meta)}</small>
    ${i.description ? `<div>${esc(i.description)}</div>` : ''}
    <div class="row">${canCheck ? `<button data-a="plus" ${i.done ? 'disabled' : ''}>✓ ${i.target > 1 ? 'Registrar' : 'Concluir'}</button>
      <button data-a="minus" ${i.count ? '' : 'disabled'}>Desfazer</button>` : ''}
    ${editable ? `<button data-a="edit">Editar</button><button data-a="del">Excluir</button>
      <button data-a="up" aria-label="Subir">↑</button><button data-a="down" aria-label="Descer">↓</button>` : ''}</div></div>`;
}
// Excluídos somem do período atual e dos próximos; continuam no passado e no histórico.
const listed = (scope, d) => L.itemsFor(data, scope, d).filter(i => !i.removed || i.period < L.periodOf(scope, today()));
const days = n => `${n} ${n === 1 ? 'dia' : 'dias'}`;
function streakCard() {
  const s = L.streak(data, today());
  return `<div class="card"><b>Sequência: ${days(s.current)}</b><br><small>Recorde: ${days(s.best)}. Conta os dias com todos os objetivos diários concluídos.</small></div>`;
}
const visible = items => data.prefs.hideDone ? items.filter(i => !i.done) : items;
const bar = s => s.total ? `<p>${s.done} de ${s.total} concluídos · ${s.pct}%</p><progress max="100" value="${s.pct}"></progress>` : `<p>Nenhum objetivo.</p>`;

function home() {
  const t = today(), d = listed('daily', t), w = listed('weekly', t);
  return `<h2>${data.prefs.name ? 'Olá, ' + esc(data.prefs.name) : 'EVOLVE'}</h2><p>${esc(new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }))}</p>
    <div class="row"><button data-a="new" data-v="daily">+ Objetivo diário</button><button data-a="new" data-v="weekly">+ Objetivo semanal</button></div>
    ${streakCard()}<h3>Hoje</h3>${bar(L.summary(d))}${visible(d).map(i => card(i, true)).join('')}
    <h3>Esta semana</h3>${bar(L.summary(w))}${visible(w).map(i => card(i, true)).join('')}`;
}
function list(scope) {
  const period = L.periodOf(scope, date), items = listed(scope, date);
  const label = scope === 'daily' ? br(period) : `${br(period)} a ${br(L.addDays(period, 6))}`;
  const past = period < L.periodOf(scope, today());
  return `<h2>${scope === 'daily' ? 'Objetivos diários' : 'Objetivos semanais'}</h2>
    <div class="row"><button data-a="move" data-v="-1">◀</button><b>${label}</b><button data-a="move" data-v="1">▶</button><button data-a="today">Hoje</button></div>
    <label>Ir para a data<input type="date" data-c="date" value="${date}"></label>
    ${past ? '<p><small>Período passado: só consulta' + (data.prefs.editPast ? ' e marcação' : '') + '.</small></p>' : `<button class="pri" data-a="new" data-v="${scope}">+ Novo objetivo</button>`}
    ${bar(L.summary(items))}${visible(items).map(i => card(i, true)).join('')}
    ${period > L.periodOf(scope, today()) ? '<p><small>Período futuro: a marcação abre quando ele chegar.</small></p>' : ''}
    ${scope === 'daily' && !past ? otherDays(period) : ''}
    ${scope === 'weekly' && !past ? '<button data-a="copy">Copiar objetivos da semana anterior</button>' : ''}`;
}
function otherDays(day) {
  const items = L.otherDays(data, day);
  return items.length ? `<h3>Repetem em outros dias</h3>${items.map(i => `<div class="card" data-id="${i.id}" data-p="${day}" data-s="daily" data-o="1">
    <b>${esc(i.title)}</b><br><small>${i.days.map(d => DAYS[d]).join(', ')}</small>
    <div class="row"><button data-a="edit">Editar</button><button data-a="del">Excluir</button></div></div>`).join('')}` : '';
}
function progress() {
  const t = today();
  const last7 = [...Array(7)].map((_, k) => L.addDays(t, -k)).map(d => ({ d, s: L.summary(L.itemsFor(data, 'daily', d)) }));
  const weeks = [...Array(6)].map((_, k) => L.addDays(L.weekStart(t), -7 * k)).map(d => ({ d, s: L.summary(L.itemsFor(data, 'weekly', d)) }));
  const line = (label, pct, extra = '') => `<div class="card">${label}: <b>${pct == null ? '—' : pct + '%'}</b> ${extra}<progress max="100" value="${pct || 0}"></progress></div>`;
  const hist = [...data.checkins].sort((a, b) => a.done_at < b.done_at ? 1 : -1).slice(0, 30).map(c => {
    const i = L.itemsFor(data, data.goals.find(g => g.id === c.goal_id).scope, c.period).find(i => i.id === c.goal_id);
    return `<li>${new Date(c.done_at).toLocaleString('pt-BR', { dateStyle:'short', timeStyle:'short' })} — ${esc(i?.title)} (${c.n}/${i?.target}, ref. ${br(c.period)})</li>`;
  }).join('');
  return `<h2>Progresso</h2>${streakCard()}<h3>Últimos 7 dias</h3>${last7.map(x => line(br(x.d), x.s.pct, (x.s.total ? `(${x.s.done} feitos, ${x.s.total - x.s.done} pendentes)` : '') + ` <button data-a="open" data-v="${x.d}">Ver dia</button>`)).join('')}
    <h3>Semanas</h3>${weeks.map(x => line('Semana de ' + br(x.d), x.s.pct, x.s.total ? `(${x.s.done}/${x.s.total})` : '')).join('')}
    <h3>Meses (média diária)</h3>${L.monthly(data, t).map(m => line(m.month.split('-').reverse().join('/'), m.pct)).join('')}
    <h3>Últimas atividades</h3><ul>${hist || '<li>Nada ainda.</li>'}</ul>`;
}
function settings() {
  const p = data.prefs;
  return `<h2>Ajustes</h2><h3>Categorias</h3>
    ${data.categories.map(c => `<div class="card row" data-id="${c.id}"><span style="flex:1">${esc(c.name)}</span><button data-a="rencat">Renomear</button><button data-a="delcat">Excluir</button></div>`).join('')}
    <form data-f="cat"><label>Nova categoria<input name="name" maxlength="40" required></label><button class="pri">Adicionar</button></form>
    ${data.categories.length ? '' : '<button data-a="suggest">Adicionar categorias sugeridas</button>'}
    <h3>Preferências</h3><form data-f="prefs"><label>Seu nome<input name="name" maxlength="40" value="${esc(p.name)}"></label>
    <label><input type="checkbox" name="hideDone" ${p.hideDone ? 'checked' : ''}> Esconder concluídos</label>
    <label><input type="checkbox" name="editPast" ${p.editPast ? 'checked' : ''}> Permitir marcar dias e semanas passados</label>
    <button class="pri">Salvar preferências</button></form>
    <h3>Conta</h3><p>${esc(user.email)}</p>
    <form data-f="newpass"><label>Nova senha<input name="password" type="password" minlength="8" required autocomplete="new-password"></label><button class="pri">Trocar senha</button></form>
    <p><button data-a="logout">Sair da conta</button></p>`;
}
function goalForm() {
  const f = form, w = f.scope === 'weekly';
  const inp = (label, name, type, value, extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  return `<h2>${f.id ? 'Editar' : 'Novo'} objetivo ${w ? 'semanal' : 'diário'}</h2>
    <p><small>${f.id ? 'Vale' : 'Começa'} ${w ? 'na semana de' : 'em'} ${br(f.period)}.</small></p><form data-f="goal">${inp('Nome', 'title', 'text', f.title, 'maxlength="120" required')}
    <label>Descrição<textarea name="description" maxlength="1000">${esc(f.description)}</textarea></label>
    <label>Categoria<select name="category_id"><option value="">Sem categoria</option>${data.categories.map(c => `<option value="${c.id}" ${c.id === f.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    ${inp('Quantas vezes para concluir', 'target', 'number', f.target, 'min="1" max="100" required inputmode="numeric"')}
    ${inp('Horário (opcional)', 'at_time', 'time', f.at_time)}
    ${inp('Duração em minutos (opcional)', 'duration_min', 'number', f.duration_min, 'min="1" max="10080" inputmode="numeric"')}
    <label><input type="checkbox" name="repeats" ${f.repeats ? 'checked' : ''}> Repetir ${w ? 'toda semana' : 'nos próximos dias'}</label>
    <p>${w ? 'Dias específicos (opcional)' : 'Em quais dias repetir (nenhum marcado = todos)'}</p>
    <div class="row">${DAYS.map((d, k) => `<label><input type="checkbox" name="days" value="${k}" ${f.days.includes(k) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
    ${w ? inp('Prazo (opcional, dentro da semana)', 'deadline', 'date', f.deadline, `min="${f.period}" max="${L.addDays(f.period, 6)}"`) : ''}
    ${f.id ? '<p><small>A mudança vale deste período em diante. O histórico não muda.</small></p>' : ''}
    <button class="pri">Salvar</button></form><button data-a="cancel">Cancelar</button>`;
}

const versionOf = i => ({ valid_from: i.period, active: true, title: i.title, description: i.description,
  category_id: i.category_id, category_name: data.categories.find(c => c.id === i.category_id)?.name ?? null,
  at_time: i.at_time || null, duration_min: i.duration_min || null, target: i.target, repeats: i.repeats,
  days: i.days, deadline: i.deadline || null });
const save = (id, scope, v) => q(sb.rpc('save_goal', { p_id: id, p_scope: scope, p: v }));

const actions = {
  nav: v => { if (v !== page || form) history.pushState({ page: v }, ''); page = v; form = null; date = today(); error = notice = ''; },
  move: v => date = L.addDays(date, Number(v) * (page === 'weekly' ? 7 : 1)),
  today: () => date = today(),
  open: d => { history.pushState({ page: 'daily' }, ''); page = 'daily'; date = d; scrollTo(0, 0); },
  new: scope => { const base = page === scope && L.periodOf(scope, date) >= L.periodOf(scope, today()) ? date : today();
    form = { scope, period: L.periodOf(scope, base), target: 1, repeats: scope === 'daily', days: [], description: '' }; history.pushState({ page, form: 1 }, ''); scrollTo(0, 0); },
  cancel: () => history.back(),
  retry: () => act(async () => {}),
  edit: (_, i) => { form = { ...i }; history.pushState({ page, form: 1 }, ''); scrollTo(0, 0); },
  del: (_, i) => confirm(`Excluir "${i.title}" deste período em diante? O histórico é mantido.`) && act(() => save(i.id, i.scope, { ...versionOf(i), active: false })),
  plus: (_, i) => act(() => q(sb.from('checkins').insert({ goal_id: i.id, period: i.period, n: i.count + 1 }))),
  minus: (_, i) => act(() => {
    const n = Math.max(...data.checkins.filter(c => c.goal_id === i.id && c.period === i.period).map(c => c.n));
    return q(sb.from('checkins').delete().eq('goal_id', i.id).eq('period', i.period).eq('n', n)); }),
  up: (_, i) => reorder(i, -1), down: (_, i) => reorder(i, 1),
  copy: () => act(async () => {
    const period = L.weekStart(date), now = L.itemsFor(data, 'weekly', period).map(i => i.title);
    const prev = L.itemsFor(data, 'weekly', L.addDays(period, -7)).filter(i => !i.removed && !i.repeats && !now.includes(i.title));
    if (!prev.length) throw new Error('Não há objetivos novos para copiar da semana anterior.');
    for (const i of prev) await save(null, 'weekly', { ...versionOf(i), valid_from: period, deadline: i.deadline ? L.addDays(i.deadline, 7) : null });
  }),
  suggest: () => act(() => q(sb.from('categories').insert(['Saúde','Estilo','Aprendizado','Cuidados pessoais','Fé'].map(name => ({ name }))))),
  rencat: (_, __, id) => { const name = prompt('Novo nome:', data.categories.find(c => c.id === id).name)?.trim();
    if (name) act(() => q(sb.from('categories').update({ name }).eq('id', id))); },
  delcat: (_, __, id) => confirm('Excluir categoria? Os objetivos continuam, sem categoria.') && act(() => q(sb.from('categories').delete().eq('id', id))),
  logout: () => act(async () => { const r = await sb.auth.signOut(); if (r.error) throw r.error;
    user = data = form = null; page = 'home'; }),
  forgot: () => { const email = prompt('Seu e-mail:')?.trim(); if (email) act(async () => {
    await q(sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }));
    notice = 'Se a conta existir, você receberá um e-mail para criar nova senha.'; }); },
};
function reorder(item, dir) {
  const items = visible(L.itemsFor(data, item.scope, item.period)).filter(i => !i.removed);
  const other = items[items.findIndex(i => i.id === item.id) + dir];
  if (other) act(async () => {
    await q(sb.from('goals').update({ position: other.position }).eq('id', item.id));
    await q(sb.from('goals').update({ position: item.position }).eq('id', other.id));
  });
}

$app.addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const el = b.closest('[data-id]');
  const item = el?.dataset.s ? (el.dataset.o ? L.otherDays(data, el.dataset.p) : L.itemsFor(data, el.dataset.s, el.dataset.p)).find(i => i.id === el.dataset.id) : null;
  actions[b.dataset.a](b.dataset.v, item, el?.dataset.id);
  if (!busy) render();
});
$app.addEventListener('change', e => { if (e.target.dataset.c === 'date' && e.target.value) { date = e.target.value; render(); } });
$app.addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target), v = Object.fromEntries(fd), kind = e.target.dataset.f;
  if (kind === 'login') act(async () => {
    email = v.email.trim();
    const cred = { email, password: v.password };
    const up = e.submitter?.value === 'up';
    const r = await q(up ? sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.href.split('#')[0] } }) : sb.auth.signInWithPassword(cred));
    if (up && !r.session) notice = 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.';
    user = r.session?.user ?? null;
  });
  if (kind === 'newpass') act(async () => { await q(sb.auth.updateUser({ password: v.password })); recovering = false; notice = 'Senha alterada.'; });
  if (kind === 'cat') act(async () => { if (!v.name.trim()) throw new Error('Dê um nome à categoria.');
    await q(sb.from('categories').insert({ name: v.name.trim() })); });
  if (kind === 'prefs') act(async () => { await q(sb.from('preferences').upsert({ user_id: user.id, data: { name: v.name.trim(), hideDone: !!v.hideDone, editPast: !!v.editPast } })); notice = 'Preferências salvas.'; });
  if (kind === 'goal') {
    const f = form;
    const next = { ...f, ...v, title: v.title.trim(), category_id: v.category_id || null, target: Number(v.target),
      duration_min: Number(v.duration_min) || null, repeats: !!v.repeats, days: fd.getAll('days').map(Number), deadline: v.deadline || null };
    // Guarda o que foi digitado caso o salvamento falhe.
    form = next;
    act(async () => {
      if (!next.title) throw new Error('Dê um nome ao objetivo.');
      if (f.scope === 'daily' && !next.repeats) next.days = [];
      await save(f.id ?? null, f.scope, versionOf(next)); form = null;
      history.back();
      if (f.scope === 'daily' && next.days.length && !next.days.includes(L.toDate(f.period).getDay()))
        notice = `Salvo. Vai aparecer em: ${next.days.map(d => DAYS[d]).join(', ')}.`;
      else notice = 'Objetivo salvo.';
    });
  }
});

// Ao voltar ao app (ou virar o dia), busca os dados de outros aparelhos.
function refresh() {
  if (!user || form || busy || document.hidden) return;
  if (today() !== lastToday) { if (date === lastToday) date = today(); lastToday = today(); }
  if (document.activeElement?.matches('input,textarea,select') || page === 'settings') return;
  const before = JSON.stringify(data), day = lastToday;
  load().then(() => { if (!form && !busy && (JSON.stringify(data) !== before || day !== rendered)) render(); }).catch(() => {});
}
addEventListener('popstate', e => { form = null; page = e.state?.page || 'home'; if (user && data) render(); });
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 60000);

async function start() {
  if (/error_description|error_code/.test(location.hash)) {
    error = 'O link do e-mail expirou ou já foi usado. Peça um novo em "Esqueci a senha".';
    history.replaceState(null, '', location.pathname);
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) { $app.innerHTML = '<h1>EVOLVE</h1><p>Falta configurar: abra o arquivo <b>config.js</b> e cole a URL e a chave do Supabase (veja o guia).</p>'; return; }
  const { createClient } = globalThis.__supabase || await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm');
  sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  sb.auth.onAuthStateChange((event, session) => setTimeout(async () => {
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    const next = session?.user ?? null, changed = next?.id !== user?.id;
    user = next;
    if (changed) { data = null; form = null; page = 'home'; if (user) { loading = true; render(); try { await load(); } catch (e) { error = friendly(e); } loading = false; } }
    render();
  }));
}
start().catch(() => $app.innerHTML = '<p class="err">Não foi possível carregar. Verifique a internet e o config.js, depois atualize a página.</p>');
