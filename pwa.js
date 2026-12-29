// Instalação como aplicativo e registro do service worker.
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const canInstall = () => !!window.installPrompt;

export async function install() {
  const prompt = window.installPrompt;
  if (!prompt) return;
  window.installPrompt = null; // cada convite do navegador só pode ser usado uma vez
  await prompt.prompt();
  await prompt.userChoice;
}

export function register(onChange) {
  addEventListener('installready', onChange);
  addEventListener('appinstalled', () => { window.installPrompt = null; onChange(); });
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('Service worker não registrado:', e));
}
