// Desempenho, comparação e insights, calculados só com o que está salvo.
import * as L from './logica.js';

const mean = v => v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
const scheduled = (data, scope, date) => L.itemsFor(data, scope, date).filter(i => !i.removed);
const firstDay = (data, today) => data.versions.reduce((m, v) => v.valid_from < m ? v.valid_from : m, today);
function* range(from, to, step = 1) { for (let d = from; d <= to; d = L.addDays(d, step)) yield d; }

// Cada vez que um objetivo esteve programado conta como uma oportunidade.
// Semanais: as semanas cuja segunda-feira cai no período.
export function performance(data, today, days) {
  const from = days === 'all' ? firstDay(data, today) : L.addDays(today, 1 - Number(days));
  const monday = L.weekStart(from) < from ? L.addDays(L.weekStart(from), 7) : from;
  const goals = new Map();
  const add = i => {
    const g = goals.get(i.id) || { id: i.id, scope: i.scope, done: 0, total: 0, sum: 0, steps: 0, stepsTotal: 0 };
    goals.set(i.id, g);
    g.title = i.title; g.total++; g.sum += i.frac; if (i.done) g.done++;
    if (L.kindOf(i) === 'quantity') { g.steps += Math.min(i.count, i.target); g.stepsTotal += i.target; }
  };
  for (const d of range(from, today)) scheduled(data, 'daily', d).forEach(add);
  for (const w of range(monday, today, 7)) scheduled(data, 'weekly', w).forEach(add);
  const latest = {};
  for (const v of data.versions) if (!latest[v.goal_id] || v.valid_from > latest[v.goal_id].valid_from) latest[v.goal_id] = v;
  return [...goals.values()].map(g => ({ ...g, pct: Math.round(100 * g.sum / g.total), active: !!latest[g.id]?.active }))
    .sort((a, b) => b.pct - a.pct || b.total - a.total || a.title.localeCompare(b.title));
}

function measure(data, from, to) {
  const days = [...range(from, to)].map(date => ({ date, ...L.summary(L.itemsFor(data, 'daily', date)) })).filter(d => d.total);
  const monday = L.weekStart(from) < from ? L.addDays(L.weekStart(from), 7) : from;
  const weeks = [...range(monday, to, 7)].map(w => L.summary(L.itemsFor(data, 'weekly', w)));
  const sum = (list, key) => list.reduce((a, x) => a + x[key], 0);
  return { from, to, pct: mean(days.map(d => d.pct)), done: sum(days, 'done') + sum(weeks, 'done'),
    weekly: { done: sum(weeks, 'done'), total: sum(weeks, 'total') }, perfect: days.filter(d => d.done === d.total).length,
    best: days.reduce((b, d) => d.pct > (b?.pct ?? 0) ? d : b, null) };
}
export const trendOf = diff => diff > 2 ? 'up' : diff < -2 ? 'down' : 'flat';
// O período atual vai até hoje; o anterior, até o mesmo ponto, para a comparação ser justa.
export function compare(data, today, kind) {
  let from, prevFrom, prevTo;
  if (kind === 'week') { from = L.weekStart(today); prevFrom = L.addDays(from, -7); prevTo = L.addDays(today, -7); }
  else {
    from = today.slice(0, 8) + '01';
    const end = L.addDays(from, -1); prevFrom = end.slice(0, 8) + '01';
    prevTo = end.slice(0, 8) + String(Math.min(Number(today.slice(8)), Number(end.slice(8)))).padStart(2, '0');
  }
  const now = measure(data, from, today), before = measure(data, prevFrom, prevTo);
  const diff = now.pct != null && before.pct != null ? now.pct - before.pct : null;
  return { now, before, diff, trend: diff == null ? null : trendOf(diff) };
}

// Insights: cada item é null quando não há dados suficientes.
export function insights(data, today) {
  const goals = performance(data, today, 30).filter(g => g.active && g.total >= 3);
  const best = goals.length && goals[0].pct > 0 ? goals[0] : null;
  const worst = goals.length > 1 && goals.at(-1).pct < goals[0].pct ? goals.at(-1) : null;
  // Hoje fica fora daqui: o dia ainda não terminou.
  const yesterday = L.addDays(today, -1);
  const history = [...range(firstDay(data, today), yesterday)]
    .map(date => ({ date, wd: L.toDate(date).getDay(), ...L.summary(L.itemsFor(data, 'daily', date)) })).filter(d => d.total);
  let weekday = null;
  if (history.length >= 14) {
    const by = [0, 1, 2, 3, 4, 5, 6].map(wd => { const v = history.filter(d => d.wd === wd).map(d => d.pct); return { wd, n: v.length, pct: mean(v) }; }).filter(x => x.n >= 2);
    if (by.length >= 3) {
      const top = Math.max(...by.map(x => x.pct));
      weekday = { pct: top, days: by.every(x => x.pct === top) ? [] : by.filter(x => x.pct === top).map(x => x.wd) };
    }
  }
  const slice = (a, b) => history.filter(d => d.date >= L.addDays(today, a) && d.date <= L.addDays(today, b)).map(d => d.pct);
  const recent = slice(-30, -1), older = slice(-60, -31);
  const evolution = recent.length >= 7 && older.length >= 7 ? { now: mean(recent), before: mean(older), diff: mean(recent) - mean(older) } : null;

  const trends = [], start = L.weekStart(today);
  const weeks = [3, 2, 1].map(n => history.filter(d => L.weekStart(d.date) === L.addDays(start, -7 * n)).map(d => d.pct));
  const enough = weeks.every(w => w.length >= 3);
  if (enough) {
    const [a, b, c] = weeks.map(mean);
    if (a < b && b < c) trends.push(`Sua média diária subiu nas últimas 3 semanas completas: ${a}%, ${b}% e ${c}%.`);
    else if (a > b && b > c) trends.push(`Nas últimas 3 semanas completas a média diária foi de ${a}%, ${b}% e ${c}%.`);
  }
  const last60 = history.filter(d => d.date >= L.addDays(today, -60));
  const end = last60.filter(d => d.wd === 0 || d.wd === 6).map(d => d.pct), mid = last60.filter(d => d.wd > 0 && d.wd < 6).map(d => d.pct);
  const compared = end.length >= 4 && mid.length >= 8;
  if (compared && Math.abs(mean(end) - mean(mid)) >= 15)
    trends.push(`Nos ${mean(end) > mean(mid) ? 'fins de semana' : 'dias úteis'} sua média é maior: ${Math.max(mean(end), mean(mid))}% contra ${Math.min(mean(end), mean(mid))}%.`);
  return { best, worst, weekday, evolution, trends, trendData: enough || compared };
}
