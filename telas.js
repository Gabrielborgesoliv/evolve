// Telas: só montam o HTML a partir do estado.
import * as L from './logica.js';
import { S, today } from './estado.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const DAYS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const br = s => s.split('-').reverse().join('/');
export const SUGGESTED = ['Saúde','Estilo','Aprendizado','Cuidados pessoais','Fé'];
export const sameName = (a, b) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');
export const missingSuggested = () => SUGGESTED.filter(n => !S.data.categories.some(c => sameName(c.name, n)));

export const errBox = () => (S.error ? `<p class="err" role="alert">${esc(S.error)}</p>` : '') + (S.notice ? `<p class="ok" role="status">${esc(S.notice)}</p>` : '');

export function authView() {
  return `<h1>EVOLVE</h1>${errBox()}` + (S.recovering
    ? `<form data-f="newpass"><label>Nova senha<input name="password" type="password" minlength="8" required></label><button class="pri">Salvar senha</button></form>`
    : `<form data-f="login"><label>E-mail<input name="email" type="email" value="${esc(S.email)}" required autocomplete="email"></label>
       <label>Senha<input name="password" type="password" minlength="8" required autocomplete="current-password"></label>
       <button class="pri" value="in">Entrar</button><button class="pri" value="up">Criar conta</button></form>
       <p><button data-a="forgot">Esqueci a senha</button></p>`);
}

const catName = i => i.period >= L.periodOf(i.scope, today())
  ? S.data.categories.find(c => c.id === i.category_id)?.name : i.category_name;
function card(i, arrows, manage = true) {
  const cur = L.periodOf(i.scope, today()), editable = manage && i.period >= cur;
  const canCheck = i.period <= cur && (i.period === cur || S.data.prefs.editPast);
  const kind = L.kindOf(i);
  const meta = [catName(i), i.at_time && '🕒 ' + i.at_time, kind !== 'duration' && i.duration_min && i.duration_min + ' min',
    i.days.length && i.days.map(d => DAYS[d]).join(', '), i.deadline && 'prazo ' + br(i.deadline),
    i.deadline && !i.done && i.deadline < today() && 'ATRASADO',
    i.scope === 'weekly' && i.period === cur && i.days.includes(new Date().getDay()) && 'PARA HOJE'].filter(Boolean).join(' · ');
  const amount = kind === 'duration' ? `${i.done && !i.minutes ? i.duration_min : i.minutes}/${i.duration_min} min` : `${Math.min(i.count, i.target)}/${i.target}`;
  const check = !canCheck ? '' : (kind === 'duration'
    ? (i.done ? '' : `<input type="number" name="minutes" min="1" max="1440" inputmode="numeric" placeholder="minutos" aria-label="Minutos feitos" style="width:110px"><button data-a="time">Registrar tempo</button>`)
    : `<button data-a="plus" ${i.done ? 'disabled' : ''}>✓ ${i.target > 1 ? 'Registrar' : 'Concluir'}</button>`)
    + `<button data-a="minus" ${i.count ? '' : 'disabled'}>Desfazer</button>`;
  return `<div class="card ${i.done ? 'done' : ''}" data-id="${i.id}" data-p="${i.period}" data-s="${i.scope}">
    <b>${esc(i.title)}</b> <span>${amount}</span><br><small>${esc(meta)}</small>
    ${i.description ? `<div>${esc(i.description)}</div>` : ''}
    <div class="row">${check}
    ${editable ? `<button data-a="edit">Editar</button><button data-a="del">Excluir</button>` : ''}
    ${editable && arrows ? '<button data-a="up" aria-label="Subir">↑</button><button data-a="down" aria-label="Descer">↓</button>' : ''}</div></div>`;
}
// Excluídos não aparecem nem contam; os registros continuam em Últimas atividades.
export const listed = (scope, d) => L.itemsFor(S.data, scope, d).filter(i => !i.removed);
const days = n => `${n} ${n === 1 ? 'dia' : 'dias'}`;
function streakCard() {
  const s = L.streak(S.data, today());
  return `<div class="card"><b>Sequência: ${days(s.current)}</b><br><small>Recorde: ${days(s.best)}. Conta os dias com todos os objetivos diários concluídos.</small></div>`;
}
export const visible = items => S.data.prefs.hideDone ? items.filter(i => !i.done) : items;
const bar = s => s.total ? `<p>${s.done} de ${s.total} concluídos · ${s.pct}%</p><progress max="100" value="${s.pct}"></progress>` : `<p>Nenhum objetivo.</p>`;

export function home() {
  const t = today(), d = listed('daily', t), w = listed('weekly', t);
  return `<h2>${S.data.prefs.name ? 'Olá, ' + esc(S.data.prefs.name) : 'EVOLVE'}</h2><p>${esc(new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }))}</p>
    <div class="row"><button data-a="new" data-v="daily">+ Objetivo diário</button><button data-a="new" data-v="weekly">+ Objetivo semanal</button></div>
    ${streakCard()}<h3>Hoje</h3>${bar(L.summary(d))}${visible(d).map(i => card(i)).join('')}
    <h3>Esta semana</h3>${bar(L.summary(w))}${visible(w).map(i => card(i)).join('')}`;
}
export function list(scope) {
  const period = L.periodOf(scope, S.date), items = listed(scope, S.date);
  const label = scope === 'daily' ? br(period) : `${br(period)} a ${br(L.addDays(period, 6))}`;
  const past = period < L.periodOf(scope, today());
  return `<h2>${scope === 'daily' ? 'Objetivos diários' : 'Objetivos semanais'}</h2>
    <div class="row"><button data-a="move" data-v="-1">◀</button><b>${label}</b><button data-a="move" data-v="1">▶</button><button data-a="today">Hoje</button></div>
    <label>Ir para a data<input type="date" data-c="date" value="${S.date}"></label>
    ${past ? '<p><small>Período passado: só consulta' + (S.data.prefs.editPast ? ' e marcação' : '') + '.</small></p>' : `<button class="pri" data-a="new" data-v="${scope}">+ Novo objetivo</button>`}
    ${bar(L.summary(items))}${visible(items).map(i => card(i, true)).join('')}
    ${period > L.periodOf(scope, today()) ? '<p><small>Período futuro: a marcação abre quando ele chegar.</small></p>' : ''}
    ${scope === 'daily' && !past ? otherDays(period) : ''}
    ${scope === 'weekly' && !past ? '<button data-a="copy">Copiar objetivos da semana anterior</button>' : ''}`;
}
function otherDays(day) {
  const items = L.otherDays(S.data, day);
  return items.length ? `<h3>Repetem em outros dias</h3>${items.map(i => `<div class="card" data-id="${i.id}" data-p="${day}" data-s="daily" data-o="1">
    <b>${esc(i.title)}</b><br><small>${i.days.map(d => DAYS[d]).join(', ')}</small>
    <div class="row"><button data-a="edit">Editar</button><button data-a="del">Excluir</button></div></div>`).join('')}` : '';
}
export function progress() {
  const t = today();
  const last7 = [...Array(7)].map((_, k) => L.addDays(t, -k)).map(d => ({ d, s: L.summary(L.itemsFor(S.data, 'daily', d)) }));
  const weeks = [...Array(6)].map((_, k) => L.addDays(L.weekStart(t), -7 * k)).map(d => ({ d, s: L.summary(L.itemsFor(S.data, 'weekly', d)) }));
  const line = (label, pct, extra = '') => `<div class="card">${label}: <b>${pct == null ? '—' : pct + '%'}</b> ${extra}<progress max="100" value="${pct || 0}"></progress></div>`;
  const hist = [...S.data.checkins].sort((a, b) => a.done_at < b.done_at ? 1 : -1).slice(0, 30).map(c => {
    const i = L.itemsFor(S.data, S.data.goals.find(g => g.id === c.goal_id).scope, c.period).find(i => i.id === c.goal_id);
    return `<li>${new Date(c.done_at).toLocaleString('pt-BR', { dateStyle:'short', timeStyle:'short' })} — ${esc(i?.title)} (${c.minutes ? c.minutes + ' min' : c.n + '/' + i?.target}, ref. ${br(c.period)})</li>`;
  }).join('');
  return `<h2>Progresso</h2>${streakCard()}<h3>Últimos 7 dias</h3>${last7.map(x => line(br(x.d), x.s.pct, (x.s.total ? `(${x.s.done} feitos, ${x.s.total - x.s.done} pendentes)` : '') + ` <button data-a="open" data-v="${x.d}">Ver dia</button>`)).join('')}
    <h3>Semanas</h3>${weeks.map(x => line('Semana de ' + br(x.d), x.s.pct, (x.s.total ? `(${x.s.done} feitos, ${x.s.total - x.s.done} pendentes)` : '') + ` <button data-a="week" data-v="${x.d}">Ver semana</button>`)).join('')}
    <h3>Meses (média dos diários)</h3>${L.monthly(S.data, t).map(m => line(m.month.split('-').reverse().join('/'), m.pct, m.pct == null && m.weekly == null ? '' : `(${m.done} feitos, ${m.pending} pendentes · semanais: ${m.weekly == null ? '—' : m.weekly + '%'})`)).join('')}
    <h3>Últimas atividades</h3><ul>${hist || '<li>Nada ainda.</li>'}</ul>`;
}
export function settings() {
  const p = S.data.prefs;
  return `<h2>Ajustes</h2><h3>Categorias</h3>
    ${S.data.categories.map(c => `<div class="card row" data-id="${c.id}"><span style="flex:1">${esc(c.name)}</span><button data-a="rencat">Renomear</button><button data-a="delcat">Excluir</button></div>`).join('')}
    <form data-f="cat"><label>Nova categoria<input name="name" maxlength="40" required></label><button class="pri">Adicionar</button></form>
    ${missingSuggested().length ? '<button data-a="suggest">Adicionar categorias sugeridas</button>' : ''}
    <h3>Preferências</h3><form data-f="prefs"><label>Seu nome<input name="name" maxlength="40" value="${esc(p.name)}"></label>
    <label><input type="checkbox" name="hideDone" ${p.hideDone ? 'checked' : ''}> Esconder concluídos</label>
    <label><input type="checkbox" name="editPast" ${p.editPast ? 'checked' : ''}> Permitir marcar dias e semanas passados</label>
    <p id="prefs-status" role="status"><small>Salvo automaticamente.</small></p></form>
    <h3>Conta</h3><p>${esc(S.user.email)}</p>
    <form data-f="newpass"><label>Nova senha<input name="password" type="password" minlength="8" required autocomplete="new-password"></label><button class="pri">Trocar senha</button></form>
    <p><button data-a="logout">Sair da conta</button></p>
    <p><button data-a="delaccount">Excluir minha conta</button></p>`;
}
export function goalForm() {
  const f = S.form, w = f.scope === 'weekly';
  const inp = (label, name, type, value, extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  return `<h2>${f.id ? 'Editar' : 'Novo'} objetivo ${w ? 'semanal' : 'diário'}</h2>
    <p><small>${f.id ? 'Vale' : 'Começa'} ${w ? 'na semana de' : 'em'} ${br(f.period)}.</small></p><form data-f="goal">${inp('Nome', 'title', 'text', f.title, 'maxlength="120" required')}
    <label>Descrição<textarea name="description" maxlength="1000">${esc(f.description)}</textarea></label>
    <label>Categoria<select name="category_id"><option value="">Sem categoria</option>${S.data.categories.map(c => `<option value="${c.id}" ${c.id === f.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>Tipo<select name="kind" data-c="kind">${[['simple','Simples (feito ou não)'],['quantity','Quantidade (várias vezes)'],['duration','Duração (tempo)']]
      .map(([k, n]) => `<option value="${k}" ${k === f.kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div data-k="quantity" ${f.kind === 'quantity' ? '' : 'hidden'}>${inp('Quantas vezes', 'target', 'number', f.target > 1 ? f.target : 2, 'min="2" max="100" inputmode="numeric"')}</div>
    <div data-k="duration" ${f.kind === 'duration' ? '' : 'hidden'}>${inp('Duração em minutos', 'duration_min', 'number', f.duration_min || 60, 'min="1" max="1440" inputmode="numeric"')}</div>
    ${inp('Horário (opcional)', 'at_time', 'time', f.at_time)}
    <label><input type="checkbox" name="repeats" ${f.repeats ? 'checked' : ''}> Repetir ${w ? 'toda semana' : 'nos próximos dias'}</label>
    <p>${w ? 'Dias específicos (opcional)' : 'Em quais dias repetir (nenhum marcado = todos)'}</p>
    <div class="row">${DAYS.map((d, k) => `<label><input type="checkbox" name="days" value="${k}" ${f.days.includes(k) ? 'checked' : ''}> ${d}</label>`).join('')}</div>
    ${w ? inp('Prazo (opcional, dentro da semana)', 'deadline', 'date', f.deadline, `min="${f.period}" max="${L.addDays(f.period, 6)}"`) : ''}
    ${f.id ? '<p><small>A mudança vale deste período em diante. O histórico não muda.</small></p>' : ''}
    <button class="pri">Salvar</button></form><button data-a="cancel">Cancelar</button>`;
}

