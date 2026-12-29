// Lembretes: liga e desliga as notificações deste aparelho.
import { SUPABASE_URL } from './config.js';
import * as D from './dados.js';

export const state = { supported: false, on: false, time: '20:00', denied: false };
const FUNCTION = `${SUPABASE_URL}/functions/v1/lembretes`;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const registration = () => navigator.serviceWorker.ready;
const current = async () => (await registration()).pushManager.getSubscription();
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const MISSING = 'Os lembretes ainda não foram configurados no Supabase (veja o guia).';

async function call(options) {
  const res = await fetch(FUNCTION, options).catch(() => null);
  if (!res?.ok) throw new Error(MISSING);
  return res.json();
}

export async function refresh() {
  state.supported = supported();
  if (!state.supported) return;
  state.denied = Notification.permission === 'denied';
  const sub = await current();
  const row = sub && (await D.q(D.sb.from('push_subscriptions').select('remind_at').eq('endpoint', sub.endpoint)))?.[0];
  state.on = !!row && Notification.permission === 'granted';
  if (row) state.time = row.remind_at.slice(0, 5);
}

export async function enable(user_id, time) {
  if (await Notification.requestPermission() !== 'granted') { state.denied = Notification.permission === 'denied'; throw new Error('Sem permissão para notificações.'); }
  const { publicKey } = await call();
  const manager = (await registration()).pushManager;
  const sub = await manager.getSubscription() || await manager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  const { endpoint, keys } = sub.toJSON();
  await D.q(D.sb.from('push_subscriptions').upsert({ endpoint, user_id, p256dh: keys.p256dh, auth: keys.auth,
    remind_at: time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, last_sent: null }));
  state.on = true; state.time = time;
}

export async function disable() {
  if (!supported()) return;
  // getRegistration não fica esperando quando não há service worker.
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (sub) {
    try { await D.q(D.sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)); }
    finally { await sub.unsubscribe(); }
  }
  state.on = false;
}

export async function test() {
  const sub = await current();
  await call({ method: 'POST', body: JSON.stringify({ test: sub?.endpoint }) });
}
