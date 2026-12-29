// Tela Progresso: resumo (insights e comparação), objetivos (desempenho) e histórico.
import * as L from './logica.js';
import * as E from './estatisticas.js';
import { S, today } from './estado.js';
import { icon } from './icones.js';
import { DAYS, FULL, esc, br, short, fmt, plural, meter, empty, streakCard, cap } from './telas.js';

const tabs = (action, options, value, label) => `<div class="seg" role="group" aria-label="${label}">${options.map(([v, n]) =>
  `<button data-a="${action}" data-v="${v}" class="${v === value ? 'on' : ''}" aria-pressed="${v === value}">${n}</button>`).join('')}</div>`;
const title = (ic, text) => `<h3>${icon(ic)}${text}</h3>`;

const TREND = { up: ['up', 'Em evolução'], flat: ['half', 'Estável'], down: ['down', 'Abaixo do período anterior'] };
function comparison() {
  const t = today(), week = S.compare === 'week', c = E.compare(S.data, t, S.compare);
  const names = week ? ['Semana atual', 'Semana anterior'] : ['Mês atual', 'Mês anterior'];
  const side = (p, name, key) => `<div class="side ${key}"><span>${name}</span><b>${p.pct == null ? '—' : p.pct + '%'}</b>${meter(p.pct || 0, 'c' + S.compare + key, name)}
    <small>${short(p.from)} a ${short(p.to)}</small><small>${plural(p.done, 'concluído', 'concluídos')}</small><small>${plural(p.perfect, 'dia completo', 'dias completos')}</small>
    ${p.weekly.total ? `<small>Semanais: ${p.weekly.done} de ${p.weekly.total}</small>` : ''}</div>`;
  const badge = c.trend ? `<p class="trend ${c.trend}">${icon(TREND[c.trend][0])}<b>${c.diff > 0 ? '+' : ''}${c.diff} p.p.</b><span>${TREND[c.trend][1]}</span></p>`
    : '<p class="muted trend-none">Ainda não há dados dos dois períodos para calcular a diferença.</p>';
  const best = c.now.best ? ` Melhor dia até agora: ${fmt(c.now.best.date, week ? { weekday: 'long' } : { day: 'numeric', month: 'long' })} (${c.now.best.pct}%).` : '';
  return `${title('compare', 'Comparação')}<section class="panel" id="comparacao">${tabs('compare', [['week', 'Semanas'], ['month', 'Meses']], S.compare, 'Período da comparação')}
    <div class="sides">${side(c.now, names[0], 'now')}${side(c.before, names[1], 'before')}</div>${badge}
    <p class="muted">${week ? 'Semana' : 'Mês'} em andamento, incluindo hoje. O período anterior vai até o mesmo dia.${best}</p></section>`;
}

const insight = (ic, label, value, detail) => `<li>${icon(ic)}<div><span>${label}</span><b>${value}</b>${detail ? `<small>${detail}</small>` : ''}</div></li>`;
const wait = 'Ainda sem dados suficientes';
function insights() {
  const x = E.insights(S.data, today());
  const goal = g => `${g.pct}% nos últimos 30 dias (${g.done} de ${g.total})`;
  const e = x.evolution, w = x.weekday;
  return `${title('spark', 'Insights')}<section class="panel" id="insights"><ul class="insights">
    ${insight('star', 'Objetivo mais consistente', x.best ? esc(x.best.title) : wait, x.best ? goal(x.best) : 'Precisa de um objetivo com 3 oportunidades e alguma conclusão.')}
    ${insight('target', 'Menor taxa de conclusão', x.worst ? esc(x.worst.title) : wait, x.worst ? goal(x.worst) : 'Precisa de pelo menos dois objetivos com taxas diferentes.')}
    ${insight('calendar', 'Melhor dia da semana', !w ? wait : !w.days.length ? 'Dias equilibrados' : cap(w.days.map(d => FULL[d]).join(' e ')), !w ? 'Precisa de 14 dias de histórico.' : `Média de ${w.pct}% nos diários`)}
    ${insight('progress', 'Últimos 30 dias x 30 anteriores', !e ? wait : `${e.diff > 0 ? '+' : ''}${e.diff} pontos`, !e ? 'Precisa de 7 dias em cada período.' : `${e.now}% agora, ${e.before}% antes`)}
    ${insight('flame', 'Tendência', x.trends.length ? x.trends.join(' ') : x.trendData ? 'Ritmo sem mudança clara' : wait, x.trends.length || x.trendData ? '' : 'Aparece depois de algumas semanas de uso.')}
  </ul></section>`;
}

function performance() {
  const list = E.performance(S.data, today(), S.range);
  const cards = list.map(g => {
    const unit = g.scope === 'daily' ? ['dia', 'dias'] : ['semana', 'semanas'];
    return `<li class="perf" data-id="${g.id}"><div class="top"><b>${esc(g.title)}</b><strong data-count="${g.pct}">${g.pct}%</strong></div>${meter(g.pct, 'p' + g.id, 'Desempenho de ' + esc(g.title))}
      <p><span>${g.done} de ${g.total} ${g.total === 1 ? unit[0] : unit[1]} concluídos</span>${g.stepsTotal ? `<span>${g.steps} de ${g.stepsTotal} etapas</span>` : ''}
      <span class="pill">${g.scope === 'daily' ? 'Diário' : 'Semanal'}</span>${g.active ? '' : '<span class="pill">Excluído</span>'}</p></li>`;
  }).join('');
  return `${title('target', 'Desempenho dos objetivos')}${tabs('range', [['7', '7 dias'], ['30', '30 dias'], ['all', 'Tudo']], S.range, 'Período do desempenho')}
    ${cards ? `<ul class="perfs">${cards}</ul>` : empty('calendar', 'Nada neste período', 'Nenhum objetivo esteve programado.')}
    <p class="muted foot">Contam só os dias (ou semanas) em que o objetivo estava programado, incluindo hoje, que ainda está em andamento.</p>`;
}

const STATUS = { full: ['ok', 'tudo concluído'], part: ['half', 'concluído em parte'], zero: ['x', 'nada concluído'] };
function calendar() {
  const t = today(), month = S.month || t.slice(0, 7), first = month + '-01';
  let cells = '<span></span>'.repeat((L.toDate(first).getDay() + 6) % 7);
  for (let d = first; d.startsWith(month); d = L.addDays(d, 1)) {
    const n = Number(d.slice(8));
    if (d > t) { cells += `<span class="day future">${n}</span>`; continue; }
    let status = L.dayStatus(S.data, d);
    if (d === t && status === 'zero') status = null; // o dia ainda não acabou
    const [mark, text] = STATUS[status] || [null, d === t ? 'em andamento' : 'sem objetivos'];
    cells += `<button class="day ${status || ''}${d === t ? ' today' : ''}" data-a="open" data-v="${d}" aria-label="${br(d)}: ${text}">${n}${mark ? icon(mark) : ''}</button>`;
  }
  return `${title('calendar', 'Calendário')}<section class="panel cal"><div class="cal-head"><button class="icon-btn" data-a="month" data-v="-1" aria-label="Mês anterior">${icon('left')}</button><b>${cap(fmt(first, { month: 'long', year: 'numeric' }))}</b><button class="icon-btn" data-a="month" data-v="1" aria-label="Próximo mês" ${month >= t.slice(0, 7) ? 'disabled' : ''}>${icon('right')}</button></div>
    <div class="cal-grid">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(d => `<span class="dow" aria-hidden="true">${d}</span>`).join('')}${cells}</div>
    <p class="legend">${Object.entries(STATUS).map(([k, [mark, text]]) => `<span><i class="day ${k}">${icon(mark)}</i>${cap(text)}</span>`).join('')}</p></section>`;
}

const column = (pct, label, key, attrs, aria) => `<button class="col" ${attrs} aria-label="${aria}"><span class="v">${pct == null ? '—' : pct + '%'}</span><span class="track"><i data-anim="${key}" style="--v:${pct || 0}"></i></span><span class="l">${label}</span></button>`;
const counts = s => s.total ? `${plural(s.done, 'feito', 'feitos')}, ${plural(s.total - s.done, 'pendente', 'pendentes')}` : 'Sem objetivos';
function history() {
  const t = today();
  const last7 = [...Array(7)].map((_, k) => L.addDays(t, k - 6)).map(d => ({ d, s: L.summary(L.itemsFor(S.data, 'daily', d)) }));
  const weeks = [...Array(6)].map((_, k) => L.addDays(L.weekStart(t), -7 * k)).map(d => ({ d, s: L.summary(L.itemsFor(S.data, 'weekly', d)) }))
    .filter((x, k) => k === 0 || x.s.total);
  const months = L.monthly(S.data, t).filter(m => m.pct != null || m.weekly != null).reverse();
  const titles = {};
  const recent = [...S.data.checkins].sort((a, b) => a.done_at < b.done_at ? 1 : -1).slice(0, 30).map(c => {
    const scope = S.data.goals.find(g => g.id === c.goal_id)?.scope;
    const i = (titles[scope + c.period] ||= L.itemsFor(S.data, scope, c.period)).find(i => i.id === c.goal_id);
    return `<li>${icon('ok')}<div><b>${esc(i?.title)}</b><br><small>${c.minutes ? c.minutes + ' min' : i?.target > 1 ? c.n + ' de ' + i.target : 'Concluído'}, referente a ${br(c.period)}. Marcado em ${new Date(c.done_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></div></li>`;
  }).join('');
  return `${calendar()}
    ${title('progress', 'Últimos 7 dias')}<section class="panel"><div class="chart">${last7.map(x => column(x.s.pct, DAYS[L.toDate(x.d).getDay()], 'd' + x.d, `data-a="open" data-v="${x.d}"`, `Ver dia ${br(x.d)}: ${counts(x.s)}`)).join('')}</div>
      <p class="muted foot">Hoje: ${counts(last7[6].s)}. Toque em uma barra para ver o dia.</p></section>
    ${title('weekly', 'Semanas')}<div class="list">${weeks.map(x => `<button class="row-link" data-a="week" data-v="${x.d}" aria-label="Ver semana de ${br(x.d)}: ${counts(x.s)}"><span class="top"><span>Semana de ${short(x.d)}</span><span>${x.s.pct == null ? '—' : x.s.pct + '%'}${icon('right')}</span></span>${meter(x.s.pct || 0, 'w' + x.d, 'Semana')}<small>${counts(x.s)}</small></button>`).join('')}</div>
    ${title('compare', 'Evolução por mês')}<section class="panel">${months.length ? `<ul class="months">${months.map(m => `<li><div class="top"><span>${cap(fmt(m.month + '-01', { month: 'long', year: 'numeric' }))}</span><span>${m.pct == null ? '—' : m.pct + '%'}</span></div>${meter(m.pct || 0, 'm' + m.month, 'Média diária')}<small>${m.done} feitos, ${m.pending} pendentes nos diários. Semanais: ${m.weekly == null ? '—' : m.weekly + '%'}</small></li>`).join('')}</ul>` : '<p class="muted">Os meses aparecem aqui conforme você usar o app.</p>'}</section>
    ${title('clock', 'Últimas atividades')}${recent ? `<ul class="list activity">${recent}</ul>` : empty('ok', 'Nada concluído ainda', 'Cada conclusão aparece aqui.')}`;
}

export function progress() {
  const head = '<header class="head"><h2>Progresso</h2></header>';
  if (!S.data.goals.length) return head + empty('sprout', 'Seu histórico começa aqui', 'Os gráficos vão sendo construídos conforme você usa o EVOLVE.', `<button class="btn soft" data-a="nav" data-v="daily">Ir para Diários</button>`);
  const body = S.tab === 'goals' ? performance() : S.tab === 'history' ? history() : streakCard() + insights() + comparison();
  return `${head}<div class="ptabs">${tabs('ptab', [['summary', 'Resumo'], ['goals', 'Objetivos'], ['history', 'Histórico']], S.tab, 'Seções do progresso')}</div><div class="tabbody">${body}</div>`;
}
