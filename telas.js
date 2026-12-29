// Telas: só montam o HTML a partir do estado.
import * as L from './logica.js';
import { S, today } from './estado.js';
import { icon } from './icones.js';
import { installed, canInstall } from './pwa.js';
import { state as reminders } from './lembretes.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const DAYS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const FULL = ['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // segunda primeiro
export const dayList = days => WEEK.filter(d => days.includes(d)).map(d => DAYS[d]).join(', ');
export const daysHint = (scope, days) => days.length ? `${scope === 'daily' ? 'Só em' : 'Lembrete em'}: ${dayList(days)}.`
  : scope === 'daily' ? 'Nenhum marcado: vale para todos os dias.' : 'Opcional.';
const br = s => s.split('-').reverse().join('/');
const short = s => br(s).slice(0, 5);
const fmt = (s, o) => L.toDate(s).toLocaleDateString('pt-BR', o);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#355B45"/><path d="M16 7a9 9 0 1 1-9 9" fill="none" stroke="#E8F0E9" stroke-width="3.5" stroke-linecap="round"/></svg>';
export const brand = `<span class="brand">${LOGO}EVOLVE</span>`;

export const errBox = () => (S.error ? `<p class="err" role="alert">${icon('alert')}<span>${esc(S.error)}</span></p>` : '')
  + (S.notice ? `<p class="ok" role="status">${icon('ok')}<span>${esc(S.notice)}</span></p>` : '');

export const loadingView = () => `<div class="boot" role="status"><span class="spinner"></span>Carregando…</div><div class="skeleton"></div><div class="skeleton"></div>`;

export function authView() {
  return `<div class="auth">${brand}${errBox()}` + (S.recovering
    ? `<h1>Criar nova senha</h1><form data-f="newpass" novalidate><label class="field"><span class="label">Nova senha</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label><button class="pri">Salvar senha</button></form>`
    : `<h1>Um dia de cada vez</h1><p class="muted">Entre para ver seus objetivos.</p>
       <form data-f="login" novalidate><label class="field"><span class="label">E-mail</span><input name="email" type="email" value="${esc(S.email)}" required autocomplete="email"></label>
       <label class="field"><span class="label">Senha</span><input name="password" type="password" minlength="8" required autocomplete="current-password" placeholder="Pelo menos 8 caracteres"></label>
       <button class="pri" value="in">Entrar</button><button class="btn soft" value="up">Criar conta</button></form>
       <button class="btn text wide" data-a="forgot">Esqueci a senha</button>`) + '</div>';
}

// Anel do botão de concluir: em quantidade, um arco por parte.
function arc(i) {
  if (i.done) return '';
  const circle = (cls, len, off) => `<circle class="${cls}" cx="19" cy="19" r="17" pathLength="100" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${-off}"/>`;
  let out = '';
  if (L.kindOf(i) === 'quantity' && i.target <= 12) {
    const step = 100 / i.target;
    for (let n = 0; n < i.target; n++) out += circle(n < i.count ? 'val' : '', step - 4, n * step);
  } else out = circle('', 100, 0) + (i.frac > 0 ? circle('val', Math.round(i.frac * 100), 0) : '');
  return `<svg class="arc" viewBox="0 0 38 38" aria-hidden="true">${out}</svg>`;
}
const menuItem = (a, ic, text, cls = '') => `<button data-a="${a}" class="${cls}">${icon(ic)}${text}</button>`;
const menu = (title, items) => `<details class="menu"><summary class="icon-btn" aria-label="Opções de ${esc(title)}">${icon('more')}</summary><div>${items}</div></details>`;

// manage: mostra o menu de editar e excluir (só nas abas Diários e Semana).
function card(i, manage) {
  const cur = L.periodOf(i.scope, today()), editable = i.period >= cur;
  const canCheck = L.canMark(S.data, i, today());
  const kind = L.kindOf(i), name = esc(i.title);
  const chip = (ic, text, cls = '') => `<span class="${cls}">${ic ? icon(ic) : ''}${text}</span>`;
  const amount = kind === 'duration' ? `${i.done && !i.minutes ? i.duration_min : i.minutes}/${i.duration_min} min`
    : kind === 'quantity' ? `${Math.min(i.count, i.target)}/${i.target}` : '';
  const meta = [amount && chip('', amount, 'amount'), kind !== 'duration' && i.duration_min && chip('timer', i.duration_min + ' min'),
    i.days.length && chip('repeat', dayList(i.days)),
    i.deadline && chip('calendar', 'Prazo ' + short(i.deadline)),
    i.deadline && !i.done && i.deadline < today() && chip('alert', 'Atrasado', 'late'),
    i.scope === 'weekly' && i.period === cur && !i.done && i.days.includes(new Date().getDay()) && chip('', 'Para hoje', 'now')].filter(Boolean).join('');
  const inner = i.done ? icon('check') : kind === 'duration' ? icon('timer') : '';
  // Concluído: tocar de novo desmarca. Duração incompleta se registra em minutos.
  const action = !canCheck ? '' : i.done ? 'minus' : kind === 'duration' ? '' : 'plus';
  const label = action === 'minus' ? `Desmarcar ${name}` : kind === 'quantity' ? `Registrar uma vez: ${name}` : `Concluir ${name}`;
  const check = action ? `<button class="check" data-a="${action}" aria-label="${label}">${arc(i)}${inner}</button>`
    : `<span class="check">${arc(i)}${inner}<span class="sr">${i.done ? 'Concluído' : 'Pendente'}</span></span>`;
  const undo = canCheck && !i.done && i.count ? `<button class="btn text" data-a="minus">${icon('undo')}Desfazer</button>` : '';
  const time = canCheck && !i.done && kind === 'duration'
    ? `<div class="timebox"><input type="number" name="minutes" min="1" max="1440" inputmode="numeric" placeholder="minutos" aria-label="Minutos feitos em ${name}"><button class="btn soft" data-a="time">Registrar</button></div>` : '';
  const options = manage && editable ? menu(i.title, menuItem('edit', 'edit', 'Editar') + menuItem('up', 'up', 'Mover para cima') + menuItem('down', 'down', 'Mover para baixo') + menuItem('del', 'trash', 'Excluir', 'danger')) : '';
  return `<article class="card goal ${i.done ? 'done' : ''}" data-id="${i.id}" data-p="${i.period}" data-s="${i.scope}">${check}
    <div class="body"><b>${name}</b>${meta ? `<div class="meta">${meta}</div>` : ''}${time}${undo}</div>${options}</article>`;
}

// Excluídos não aparecem nem contam; os registros continuam em Últimas atividades.
export const listed = (scope, d) => L.itemsFor(S.data, scope, d).filter(i => !i.removed);
export const visible = items => S.data.prefs.hideDone ? items.filter(i => !i.done) : items;

const empty = (ic, title, text, button = '') => `<div class="empty">${icon(ic)}<b>${title}</b><p>${text}</p>${button}</div>`;
const addButton = (scope, text, cls = 'pri') => `<button class="${cls === 'pri' ? 'pri' : 'btn ' + cls}" data-a="new" data-v="${scope}">${icon('plus')}${text}</button>`;
// Objetivo que não vale no dia: aparece apagado e sem botão de concluir.
function offCard(i, manage) {
  const editable = manage && i.period >= today();
  return `<article class="card goal off" data-id="${i.id}" data-p="${i.period}" data-s="daily" data-o="1"><span class="check">${icon('half')}</span>
    <div class="body"><b>${esc(i.title)}</b><div class="meta"><span class="tag">Não programado ${i.period === today() ? 'hoje' : 'neste dia'}</span><span>${icon('repeat')}${dayList(i.days)}</span></div></div>
    ${editable ? menu(i.title, menuItem('edit', 'edit', 'Editar') + menuItem('del', 'trash', 'Excluir', 'danger')) : ''}</article>`;
}
// Lista, ou a explicação de por que ela está vazia.
function goalList(items, scope, manage, past, off = []) {
  const shown = visible(items), rows = shown.map(i => card(i, manage)).join('') + off.map(i => offCard(i, manage)).join('');
  const list = rows ? `<div class="list">${rows}</div>` : '';
  if (shown.length) return list;
  const when = scope === 'daily' ? 'neste dia' : 'nesta semana';
  const where = scope === 'daily' ? 'Diários' : 'Semana';
  const message = items.length ? empty('ok', 'Tudo concluído', 'Os concluídos estão escondidos nas suas preferências.')
    : past ? empty('calendar', 'Nada registrado', `Não havia objetivos programados ${when}.`)
    : empty('sprout', `Nenhum objetivo ${when}`, manage ? 'Comece pequeno. Um objetivo já é um bom começo.' : `Crie objetivos na aba ${where}.`);
  return message + list;
}
const meter = (v, key, label) => `<span class="meter" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}"><i data-anim="${key}" style="--v:${v}"></i></span>`;
const summaryBar = (s, key) => s.total ? `<div class="summary"><p><span>${s.done} de ${s.total} concluídos</span><span>${s.pct}%</span></p>${meter(s.pct, key, 'Progresso')}</div>` : '';

function streakCard() {
  const s = L.streak(S.data, today());
  return `<div class="streak">${icon('flame')}<div><span>Sequência: <b>${plural(s.current, 'dia', 'dias')}</b></span><small>Recorde: ${plural(s.best, 'dia', 'dias')}. Conta os dias com todos os diários concluídos.</small></div></div>`;
}

export function home() {
  const t = today(), d = listed('daily', t), w = listed('weekly', t), s = L.summary(d), ws = L.summary(w);
  const h = new Date().getHours(), hello = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const pct = s.pct ?? 0;
  const ring = `<div class="ring" role="img" aria-label="Progresso de hoje: ${pct}%"><svg viewBox="0 0 112 112"><circle cx="56" cy="56" r="50"/><circle class="val ${pct ? '' : 'zero'}" data-anim="hoje" style="--v:${pct}" cx="56" cy="56" r="50" pathLength="100"/></svg><b>${pct}%</b></div>`;
  const info = s.total ? `<p class="sr">${s.done} de ${s.total} concluídos · ${s.pct}%</p><div class="stats"><div><b>${s.total}</b><span>objetivos</span></div><div><b>${s.done}</b><span>feitos</span></div><div><b>${s.total - s.done}</b><span>pendentes</span></div></div>`
    : '<p class="muted">Ainda não há objetivos para hoje.</p>';
  return `<header class="head"><div>${brand}<h2>${hello}${S.data.prefs.name ? ', ' + esc(S.data.prefs.name) : ''}</h2><p class="date">${esc(fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div></header>
    <section class="hero">${ring}<div><h3>Hoje</h3>${info}</div></section>${streakCard()}
    <h3>Objetivos de hoje</h3>${goalList(d, 'daily', false, false, L.otherDays(S.data, t))}
    <h3>Esta semana</h3>${summaryBar(ws, 'semana')}${goalList(w, 'weekly', false, false)}`;
}

export function list(scope) {
  const daily = scope === 'daily', t = today(), cur = L.periodOf(scope, t);
  const period = L.periodOf(scope, S.date), items = listed(scope, S.date), past = period < cur, end = L.addDays(period, 6);
  const rel = daily ? { [L.addDays(t, -1)]: 'Ontem', [t]: 'Hoje', [L.addDays(t, 1)]: 'Amanhã' }[period]
    : { [L.addDays(cur, -7)]: 'Semana passada', [cur]: 'Esta semana', [L.addDays(cur, 7)]: 'Próxima semana' }[period];
  const title = daily ? rel || fmt(period, { weekday: 'long' }).replace(/^./, c => c.toUpperCase()) : rel || 'Semana';
  const range = daily ? fmt(period, { day: 'numeric', month: 'long', year: 'numeric' }) : `${br(period)} a ${br(end)}`;
  const step = daily ? 'dia' : 'semana';
  return `<header class="head"><h2>${daily ? 'Objetivos diários' : 'Objetivos semanais'}</h2>${period !== cur ? `<button class="btn soft" data-a="today">${daily ? 'Hoje' : 'Atual'}</button>` : ''}</header>
    <div class="period"><button class="icon-btn" data-a="move" data-v="-1" aria-label="${daily ? 'Dia' : 'Semana'} anterior">${icon('left')}</button>
      <div class="when"><b>${title}</b><small>${icon('calendar')}${range}</small><input type="date" data-c="date" value="${S.date}" aria-label="Escolher ${step}"></div>
      <button class="icon-btn" data-a="move" data-v="1" aria-label="Próximo período">${icon('right')}</button></div>
    ${past ? `<p class="note">${icon('clock')}Período passado: só consulta${S.data.prefs.editPast ? ' e marcação' : ''}.</p><div class="actions"></div>` : ''}
    ${period > cur ? `<p class="note">${icon('clock')}Período futuro: a marcação abre quando ele chegar.</p><div class="actions"></div>` : ''}
    ${summaryBar(L.summary(items), scope + period)}${goalList(items, scope, true, past, daily ? L.otherDays(S.data, period) : [])}
    ${past ? '' : `<div class="actions">${addButton(scope, 'Novo objetivo')}${daily ? '' : `<button class="btn" data-a="copy">${icon('copy')}Copiar semana anterior</button>`}</div>`}`;
}
const column = (pct, label, key, attrs, aria) => `<${attrs ? 'button ' + attrs : 'div'} class="col" aria-label="${aria}"><span class="v">${pct == null ? '—' : pct + '%'}</span><span class="track"><i data-anim="${key}" style="--v:${pct || 0}"></i></span><span class="l">${label}</span></${attrs ? 'button' : 'div'}>`;

function weekCard() {
  const { now, before, weekly } = L.weekReview(S.data, today());
  if (now.pct == null && !weekly.total) return '';
  const diff = now.pct != null && before.pct != null ? now.pct - before.pct : null;
  const compare = diff == null ? 'Sem semana anterior para comparar.' : diff === 0 ? 'Igual aos mesmos dias da semana passada.'
    : `${Math.abs(diff)} pontos ${diff > 0 ? 'acima' : 'abaixo'} dos mesmos dias da semana passada.`;
  const stat = (v, label) => `<div><b>${v}</b><span>${label}</span></div>`;
  return `<h3>Resumo da semana</h3><section class="panel"><div class="stats">${stat(now.pct == null ? '—' : now.pct + '%', 'média dos diários')}${stat(now.done, now.done === 1 ? 'conclusão' : 'conclusões')}${stat(now.perfect, now.perfect === 1 ? 'dia completo' : 'dias completos')}</div>
    <p class="compare">${compare}</p><p class="muted">${now.best ? `Melhor dia: ${fmt(now.best.date, { weekday: 'long' })} (${now.best.pct}%).` : 'Ainda não há um melhor dia.'}${weekly.total ? ` Semanais: ${weekly.done} de ${weekly.total}.` : ''}</p></section>`;
}
const STATUS = { full: ['ok', 'tudo concluído'], part: ['half', 'concluído em parte'], zero: ['x', 'nada concluído'] };
function calendar() {
  const t = today(), month = S.month || t.slice(0, 7), first = month + '-01';
  const blanks = (L.toDate(first).getDay() + 6) % 7;
  let cells = '<span></span>'.repeat(blanks);
  for (let d = first; d.startsWith(month); d = L.addDays(d, 1)) {
    const n = Number(d.slice(8)), isToday = d === t ? ' today' : '';
    if (d > t) { cells += `<span class="day future">${n}</span>`; continue; }
    let status = L.dayStatus(S.data, d);
    if (d === t && status === 'zero') status = null; // o dia ainda não acabou
    const [mark, text] = STATUS[status] || [null, d === t ? 'em andamento' : 'sem objetivos'];
    cells += `<button class="day ${status || ''}${isToday}" data-a="open" data-v="${d}" aria-label="${br(d)}: ${text}">${n}${mark ? icon(mark) : ''}</button>`;
  }
  const title = fmt(first, { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());
  return `<h3>Calendário</h3><section class="panel cal"><div class="cal-head"><button class="icon-btn" data-a="month" data-v="-1" aria-label="Mês anterior">${icon('left')}</button><b>${title}</b><button class="icon-btn" data-a="month" data-v="1" aria-label="Próximo mês" ${month >= t.slice(0, 7) ? 'disabled' : ''}>${icon('right')}</button></div>
    <div class="cal-grid">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(d => `<span class="dow" aria-hidden="true">${d}</span>`).join('')}${cells}</div>
    <p class="legend">${Object.entries(STATUS).map(([k, [mark, text]]) => `<span><i class="day ${k}">${icon(mark)}</i>${text.replace(/^./, c => c.toUpperCase())}</span>`).join('')}</p></section>`;
}

export function remindersBlock() {
  if (!reminders.supported) return '<p class="muted" style="padding-top:12px">Este navegador não permite lembretes.</p>';
  if (reminders.denied) return '<p class="muted" style="padding-top:12px">As notificações estão bloqueadas. Libere nas configurações do Android, em Apps, EVOLVE (ou Chrome), Notificações.</p>';
  return `<p class="muted" style="padding-top:12px">${reminders.on ? `Ligados: aviso às ${reminders.time} se faltar algum objetivo do dia.` : 'Receba um aviso se ainda faltar algum objetivo do dia.'}</p>
    <label class="field"><span class="label">Horário</span><input type="time" id="remind-time" value="${reminders.time}"></label>
    <button class="pri wide" data-a="remind">${reminders.on ? 'Salvar horário' : 'Ativar lembretes'}</button>
    ${reminders.on ? '<button class="btn wide" data-a="remindtest">Enviar notificação de teste</button><button class="btn text wide" data-a="remindoff">Desativar neste aparelho</button>' : ''}`;
}

export function progress() {
  const t = today();
  const head = '<header class="head"><h2>Progresso</h2></header>';
  if (!S.data.goals.length) return head + empty('sprout', 'Seu histórico começa aqui', 'Os gráficos vão sendo construídos conforme você usa o EVOLVE.', `<button class="btn soft" data-a="nav" data-v="daily">Ir para Diários</button>`);
  const last7 = [...Array(7)].map((_, k) => L.addDays(t, k - 6)).map(d => ({ d, s: L.summary(L.itemsFor(S.data, 'daily', d)) }));
  const now = last7[6].s;
  const weeks = [...Array(6)].map((_, k) => L.addDays(L.weekStart(t), -7 * k)).map(d => ({ d, s: L.summary(L.itemsFor(S.data, 'weekly', d)) }))
    .filter((x, k) => k === 0 || x.s.total);
  const months = L.monthly(S.data, t).filter(m => m.pct != null || m.weekly != null).reverse();
  const counts = s => s.total ? `${plural(s.done, 'feito', 'feitos')}, ${plural(s.total - s.done, 'pendente', 'pendentes')}` : 'Sem objetivos';
  const titles = {};
  const hist = [...S.data.checkins].sort((a, b) => a.done_at < b.done_at ? 1 : -1).slice(0, 30).map(c => {
    const scope = S.data.goals.find(g => g.id === c.goal_id)?.scope;
    const i = (titles[scope + c.period] ||= L.itemsFor(S.data, scope, c.period)).find(i => i.id === c.goal_id);
    return `<li>${icon('ok')}<div><b>${esc(i?.title)}</b><br><small>${c.minutes ? c.minutes + ' min' : i?.target > 1 ? c.n + ' de ' + i.target : 'Concluído'}, referente a ${br(c.period)}. Marcado em ${new Date(c.done_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></div></li>`;
  }).join('');
  return `${head}${streakCard()}${weekCard()}${calendar()}
    <h3>Últimos 7 dias</h3><section class="panel"><div class="chart">${last7.map(x => column(x.s.pct, DAYS[L.toDate(x.d).getDay()], 'd' + x.d, `data-a="open" data-v="${x.d}"`, `Ver dia ${br(x.d)}: ${counts(x.s)}`)).join('')}</div>
      <p class="muted" style="margin-top:12px">Hoje: ${counts(now)}. Toque em uma barra para ver o dia.</p></section>
    <h3>Semanas</h3><div class="list">${weeks.map(x => `<button class="row-link" data-a="week" data-v="${x.d}" aria-label="Ver semana de ${br(x.d)}: ${counts(x.s)}"><span class="top"><span>Semana de ${short(x.d)}</span><span>${x.s.pct == null ? '—' : x.s.pct + '%'}${icon('right')}</span></span>${meter(x.s.pct || 0, 'w' + x.d, 'Semana')}<small>${counts(x.s)}</small></button>`).join('')}</div>
    <h3>Evolução por mês</h3><section class="panel">${months.length ? `<ul class="months">${months.map(m => `<li><div class="top"><span>${fmt(m.month + '-01', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase())}</span><span>${m.pct == null ? '—' : m.pct + '%'}</span></div>${meter(m.pct || 0, 'm' + m.month, 'Média diária')}<small>${m.done} feitos, ${m.pending} pendentes nos diários. Semanais: ${m.weekly == null ? '—' : m.weekly + '%'}</small></li>`).join('')}</ul>` : '<p class="muted">Os meses aparecem aqui conforme você usar o app.</p>'}</section>
    <h3>Últimas atividades</h3>${hist ? `<ul class="list activity">${hist}</ul>` : empty('ok', 'Nada concluído ainda', 'Cada conclusão aparece aqui.')}`;
}

const toggle = (name, text, on) => `<label class="switch"><span>${text}</span><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
const seg = (name, options, value, attrs = '') => `<div class="seg" role="radiogroup">${options.map(([v, n]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''} ${attrs}>${n}</label>`).join('')}</div>`;

export function installBlock() {
  if (installed()) return `<div class="row-item">${icon('ok')}<span>Você está usando o EVOLVE instalado.</span></div>`;
  if (canInstall()) return `<p class="muted" style="padding:12px 0 2px">Abra o EVOLVE direto da tela inicial, em tela cheia.</p><button class="pri wide" data-a="install">${icon('plus')}Instalar aplicativo</button>`;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return `<p class="muted" style="padding-top:12px">${ios ? 'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.'
    : 'No Chrome, toque no menu ⋮ e escolha “Instalar app” ou “Adicionar à tela inicial” e depois “Instalar”. Se já instalou, abra pelo ícone do EVOLVE.'}</p>`;
}

export function settings() {
  const p = S.data.prefs;
  return `<header class="head"><h2>Ajustes</h2></header>
    <h3>Preferências</h3><form data-f="prefs" class="group" novalidate>
      <label class="field"><span class="label">Seu nome</span><input name="name" maxlength="40" value="${esc(p.name)}" autocomplete="nickname"></label>
      ${toggle('hideDone', 'Esconder objetivos concluídos', p.hideDone)}${toggle('editPast', 'Permitir marcar dias e semanas passados', p.editPast)}
      <span class="label">Aparência</span>${seg('theme', [['auto', 'Automática'], ['light', 'Clara'], ['dark', 'Escura']], p.theme || 'auto')}
      <p id="prefs-status" class="muted" role="status" style="margin-top:12px">Salvo automaticamente.</p></form>
    <h3>Lembretes</h3><section class="group" id="app-lembretes">${remindersBlock()}</section>
    <h3>Aplicativo</h3><section class="group" id="app-install">${installBlock()}</section>
    <h3>Conta</h3><section class="group">
      <div class="row-item">${icon('user')}<span>${esc(S.user.email)}</span></div>
      <details class="more"><summary>${icon('key')}Trocar senha</summary><form data-f="newpass" novalidate><label class="field"><span class="label">Nova senha</span><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="Pelo menos 8 caracteres"></label><button class="pri wide">Salvar nova senha</button></form></details>
      <button class="btn wide" data-a="logout">${icon('logout')}Sair da conta</button>
      <button class="btn text danger wide" data-a="delaccount">Excluir minha conta</button></section>`;
}

const weekdays = f => `<fieldset class="group-field"><legend class="label">${f.scope === 'daily' ? 'Dias da semana' : 'Dias de lembrete'}</legend>
  <div class="days">${WEEK.map(d => `<label><input type="checkbox" name="days" value="${d}" aria-label="${FULL[d]}" ${f.days.includes(d) ? 'checked' : ''}>${DAYS[d]}</label>`).join('')}</div>
  <p class="muted hint" id="days-hint" role="status">${daysHint(f.scope, f.days)}</p></fieldset>`;

export function goalForm() {
  const f = S.form, w = f.scope === 'weekly';
  const field = (label, html) => `<label class="field"><span class="label">${label}</span>${html}</label>`;
  const inp = (name, type, value, extra = '') => `<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
  return `<div class="sheet"><header class="head"><div><h2>${f.id ? 'Editar' : 'Novo'} objetivo ${w ? 'semanal' : 'diário'}</h2>
    <p class="muted">${f.id ? 'Vale' : 'Começa'} ${w ? 'na semana de' : 'em'} ${br(f.period)}.${f.id ? ' O histórico anterior não muda.' : ''}</p></div></header>
    <form data-f="goal" novalidate>
    ${field('Nome', inp('title', 'text', f.title, `maxlength="120" required placeholder="${w ? 'Ex.: correr no parque' : 'Ex.: ler antes de dormir'}"`))}
    <div class="group-field"><span class="label">Tipo</span>${seg('kind', [['simple', 'Simples'], ['quantity', 'Quantidade'], ['duration', 'Duração']], f.kind, 'data-c="kind"')}</div>
    <div data-k="quantity" ${f.kind === 'quantity' ? '' : 'hidden'}>${field('Quantas vezes', inp('target', 'number', f.target > 1 ? f.target : 2, 'min="2" max="100" inputmode="numeric"'))}</div>
    <div data-k="duration" ${f.kind === 'duration' ? '' : 'hidden'}>${field('Duração em minutos', inp('duration_min', 'number', f.duration_min || 60, 'min="1" max="1440" inputmode="numeric"'))}</div>
    ${w ? `<div class="group-field">${toggle('repeats', 'Repetir toda semana', f.repeats)}</div>
      <details class="more" ${f.days.length || f.deadline ? 'open' : ''}><summary>Mais opções</summary>${weekdays(f)}${field('Prazo (opcional, dentro da semana)', inp('deadline', 'date', f.deadline, `min="${f.period}" max="${L.addDays(f.period, 6)}"`))}</details>` : weekdays(f)}
    <div class="form-actions"><button type="button" class="btn" data-a="cancel">Cancelar</button><button class="pri">Salvar</button></div></form></div>`;
}
