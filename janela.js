// Janela de confirmação (substitui os avisos padrão do navegador).
// Devolve null se cancelar; o texto digitado, ou true, se confirmar.
export function ask({ title, text = '', ok = 'Confirmar', danger = false, input }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h3></h3><p></p>${input ? '<input aria-label="">' : ''}<div class="form-actions"><button type="button" class="btn" data-no>Cancelar</button><button class="btn ${danger ? 'danger' : 'pri'}" data-ok></button></div></form>`;
    d.querySelector('h3').textContent = title;
    d.querySelector('p').textContent = text;
    d.querySelector('[data-ok]').textContent = ok;
    const field = d.querySelector('input');
    if (field) {
      Object.assign(field, { type: input.type || 'text', value: input.value || '', maxLength: input.max || 120 });
      field.setAttribute('aria-label', input.label || title);
    }
    let result = null;
    d.querySelector('form').addEventListener('submit', () => result = field ? field.value : true);
    d.querySelector('[data-no]').addEventListener('click', () => d.close());
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    document.body.append(d);
    d.showModal();
  });
}
