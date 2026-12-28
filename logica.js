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
  for (const c of data.checkins) counts[c.goal_id + c.period] = (counts[c.goal_id + c.period] || 0) + 1;
  const ix = { versions, counts }; cache.set(data, ix); return ix;
}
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
    out.push({ ...cur, deadline, id: g.id, scope, position: g.position, period, count,
      done: count >= cur.target, removed: !applies });
  }
  return out.sort((a, b) => a.position - b.position);
}
export function summary(all) {
  const items = all.filter(i => !i.removed || i.done); // excluído e pendente não conta
  const total = items.length, done = items.filter(i => i.done).length;
  const pct = total ? Math.round(100 * items.reduce((s, i) => s + Math.min(i.count / i.target, 1), 0) / total) : null;
  return { total, done, pct };
}
// Diários ativos que repetem, mas não caem neste dia da semana.
export function otherDays(data, date) {
  const shown = new Set(itemsFor(data, 'daily', date).map(i => i.id)), out = [];
  for (const g of data.goals) {
    const v = g.scope === 'daily' && !shown.has(g.id) && (index(data).versions[g.id] || []).find(v => v.valid_from <= date);
    if (v && v.active && v.repeats && v.days.length) out.push({ ...v, id: g.id, scope: 'daily', position: g.position, period: date, count: 0 });
  }
  return out.sort((a, b) => a.position - b.position);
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
// Média das porcentagens diárias por mês (ignora dias sem objetivos e futuros).
export function monthly(data, today, months = 6) {
  const out = [], t = toDate(today);
  for (let m = months - 1; m >= 0; m--) {
    const d = new Date(t.getFullYear(), t.getMonth() - m, 1, 12), key = iso(d).slice(0, 7), vals = [];
    for (let day = iso(d); day.startsWith(key) && day <= today; day = addDays(day, 1)) {
      const s = summary(itemsFor(data, 'daily', day));
      if (s.total) vals.push(s.pct);
    }
    out.push({ month: key, pct: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null });
  }
  return out;
}
