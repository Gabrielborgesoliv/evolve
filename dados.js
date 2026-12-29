// Acesso ao Supabase: carregar, salvar e traduzir erros.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export let sb;
export const configured = !!(SUPABASE_URL && SUPABASE_KEY);
export async function connect() {
  const { createClient } = globalThis.__supabase || await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm');
  return sb = createClient(SUPABASE_URL, SUPABASE_KEY);
}
export async function q(promise) { const r = await promise; if (r.error) throw r.error; return r.data; }

const TABLES = { goals: ['id'], goal_versions: ['goal_id', 'valid_from'], checkins: ['goal_id', 'period', 'n'], preferences: ['user_id'] };
export const ALL = Object.keys(TABLES);
// Em blocos: o Supabase devolve no máximo 1000 linhas por vez.
async function all(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let query = sb.from(table).select('*');
    for (const col of TABLES[table]) query = query.order(col);
    const part = await q(query.range(from, from + 999));
    rows.push(...part);
    if (part.length < 1000) return rows;
  }
}
// Devolve só os pedaços pedidos, já com os nomes usados pelo app.
export async function fetchTables(tables) {
  const out = {};
  await Promise.all(tables.map(async t => {
    const rows = await all(t);
    if (t === 'goal_versions') out.versions = rows;
    else if (t === 'preferences') out.prefs = rows[0]?.data || {};
    else out[t] = rows;
  }));
  return out;
}
// Registros de um único objetivo em um período (bem mais leve que baixar tudo).
export const fetchSlice = (goal, period) =>
  q(sb.from('checkins').select('*').eq('goal_id', goal).eq('period', period).order('n').range(0, 999));

export const friendly = e => {
  const m = e.message || String(e);
  const map = [
    [/Failed to fetch|NetworkError|Load failed/i, 'Sem conexão. Nada foi salvo; tente de novo.'],
    [/push_subscriptions/i, 'Falta atualizar o banco: rode o arquivo atualizacao-2.sql no Supabase.'],
    [/minutes|swap_goals|delete_account|schema cache/i, 'Falta atualizar o banco: rode o arquivo atualizacao-1.sql no Supabase.'],
    [/Invalid login/i, 'E-mail ou senha incorretos.'],
    [/already registered/i, 'Este e-mail já tem conta. Toque em Entrar.'],
    [/Email not confirmed/i, 'Confirme o e-mail pelo link recebido antes de entrar.'],
    [/rate limit|security purposes/i, 'Muitas tentativas. Espere alguns minutos.'],
    [/different from the old/i, 'A nova senha precisa ser diferente da atual.'],
    [/weak|Password should/i, 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.'],
    [/Signups not allowed/i, 'A criação de novas contas está desativada.'],
    [/JWT|session/i, 'Sua sessão expirou. Saia e entre novamente.'],
  ];
  return map.find(([re]) => re.test(m))?.[1] || (e.code === '23505' ? 'Esse item já existe (talvez salvo em outro aparelho).' : m);
};
