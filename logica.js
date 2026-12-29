// Regras de datas, histórico e progresso (sem tela nem banco).
export const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const toDate = s => new Date(s + 'T12:00:00');
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekStart = s => addDays(s, -((toDate(s).getDay() + 6) % 7)); // segunda-feira
export const periodOf = (scope, date) => scope === 'weekly' ? weekStart(date) : date;

// Índice por objetivo, para os gráficos continuarem rápidos com muito histórico.
const cache = new WeakMap();
function index(data) {
  if (cache.has(data)) return cache.get(data);
  const versions = {}, counts = {};
  for (const v of data.versions) (versions[v.goal_id] ||= []).push(v);
  for (const k in versions) versions[k].sort((a, b) => a.valid_from < b.valid_from ? 1 : -1);
  const minutes = {}, full = {};
  for (const c of data.checkins) {
    const k = c.goal_id + c.period;
    counts[k] = (counts[k] || 0) + 1;
    if (c.minutes) minutes[k] = (minutes[k] || 0) + c.minutes; else full[k] = true;
  }
  const ix = { versions, counts, minutes, full }; cache.set(data, ix); return ix;
}
// Tipo do objetivo: duração (tempo a cumprir), quantidade ou simples.
export const kindOf = v => v.duration_min && v.target === 1 ? 'duration' : v.target > 1 ? 'quantity' : 'simple';
// Objetivos que valem em um dia (daily) ou semana (weekly).
export function itemsFor(data, scope, date) {
  const period = periodOf(scope, date), out = [];
  for (const g of data.goals) {
    if (g.scope !== scope) continue;
    const v = (index(data).versions[g.id] || []).filter(v => v.valid_from <= period);
    if (!v.length) continue;
    const count = index(data).counts[g.id + period] || 0;
    let cur = v[0];
    const applies = cur.active && (cur.repeats || cur.valid_from === period) &&
      (scope === 'weekly' || !cur.repeats || !cur.days.length || cur.days.includes(toDate(period).getDay()));
    if (!applies && !count) continue;          // registro feito nunca some
    if (!cur.active) cur = v.find(x => x.active) || cur;
    // Prazo de objetivo semanal repetido acompanha a semana (mesmo dia da semana).
    const deadline = cur.deadline && cur.repeats && scope === 'weekly'
      ? addDays(period, (toDate(cur.deadline).getDay() + 6) % 7) : cur.deadline;
    const ix = index(data), k = g.id + period, minutes = ix.minutes[k] || 0;
    // Registro sem minutos (inclusive os antigos) vale como conclusão completa.
    const done = kindOf(cur) === 'duration' ? !!ix.full[k] || minutes >= cur.duration_min : count >= cur.target;
    const frac = done ? 1 : kindOf(cur) === 'duration' ? minutes / cur.duration_min : count / cur.target;
    out.push({ ...cur, deadline, id: g.id, scope, position: g.position, period, count, minutes, done, frac, removed: !applies });
  }
  return out.sort((a, b) => a.position - b.position);
}
export function summary(all) {
  const items = all.filter(i => !i.removed); // excluído não conta em lugar nenhum
  const total = items.length, done = items.filter(i => i.done).length;
  const pct = total ? Math.round(100 * items.reduce((s, i) => s + i.frac, 0) / total) : null;
  return { total, done, pct };
}
// Diários que existem na data, mas não estão programados para o dia da semana dela.
export function otherDays(data, date) {
  const scheduled = new Set(itemsFor(data, 'daily', date).filter(i => !i.removed).map(i => i.id)), out = [];
  for (const g of data.goals) {
    const v = g.scope === 'daily' && !scheduled.has(g.id) && (index(data).versions[g.id] || []).find(v => v.valid_from <= date);
    if (v && v.active && v.repeats && v.days.length) out.push({ ...v, id: g.id, scope: 'daily', position: g.position, period: date, count: 0, off: true });
  }
  return out.sort((a, b) => a.position - b.position);
}
// Só dá para marcar ou desmarcar um objetivo programado, no período dele (passado, só se permitido).
export function canMark(data, item, today) {
  const current = periodOf(item.scope, today);
  if (item.period > current || (item.period < current && !data.prefs.editPast)) return false;
  return itemsFor(data, item.scope, item.period).some(i => i.id === item.id && !i.removed);
}
// Sequência: dias seguidos com todos os diários concluídos.
// Dia sem objetivo não conta nem quebra; hoje incompleto ainda não quebra.
export function streak(data, today) {
  const first = data.versions.reduce((m, v) => v.valid_from < m ? v.valid_from : m, today);
  let run = 0, best = 0;
  for (let day = first; day <= today; day = addDays(day, 1)) {
    const s = summary(itemsFor(data, 'daily', day));
    if (!s.total) continue;
    if (s.done === s.total) best = Math.max(best, ++run);
    else if (day !== today) run = 0;
  }
  return { current: run, best };
}
// Por mês: média dos dias (diários) e das semanas iniciadas no mês (semanais).
export function monthly(data, today, months = 6) {
  const out = [], t = toDate(today);
  const avg = v => v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  for (let m = months - 1; m >= 0; m--) {
    const d = new Date(t.getFullYear(), t.getMonth() - m, 1, 12), key = iso(d).slice(0, 7), days = [], weeks = [];
    let done = 0, pending = 0;
    for (let day = iso(d); day.startsWith(key) && day <= today; day = addDays(day, 1)) {
      const s = summary(itemsFor(data, 'daily', day));
      if (s.total) { days.push(s.pct); done += s.done; pending += s.total - s.done; }
      if (toDate(day).getDay() === 1) { const w = summary(itemsFor(data, 'weekly', day)); if (w.total) weeks.push(w.pct); }
    }
    out.push({ month: key, pct: avg(days), weekly: avg(weeks), done, pending });
  }
  return out;
}
// Cor do dia no calendário: tudo feito, parte feita ou nada. Sem objetivo não tem cor.
export function dayStatus(data, date) {
  const s = summary(itemsFor(data, 'daily', date));
  return !s.total ? null : s.done === s.total ? 'full' : s.pct > 0 ? 'part' : 'zero';
}
// Semana atual contra os mesmos dias da semana anterior.
export function weekReview(data, today) {
  const start = weekStart(today), days = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);
  const measure = list => {
    const rows = list.map(date => ({ date, ...summary(itemsFor(data, 'daily', date)) })).filter(r => r.total);
    return { pct: rows.length ? Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length) : null,
      done: rows.reduce((a, r) => a + r.done, 0), perfect: rows.filter(r => r.done === r.total).length,
      best: rows.reduce((b, r) => r.pct > (b?.pct ?? 0) ? r : b, null) };
  };
  return { now: measure(days), before: measure(days.map(d => addDays(d, -7))), weekly: summary(itemsFor(data, 'weekly', today)) };
}
