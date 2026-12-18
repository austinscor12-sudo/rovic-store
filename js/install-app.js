/* ROVIC® | instalación como app (Tienda y Panel)
   - Registra el Service Worker.
   - Captura beforeinstallprompt (Android / Windows / Mac con Chrome o Edge).
   - En Safari de iPhone/iPad muestra instrucciones visuales.
   Cualquier botón con id que empiece con "btn-install" dispara la instalación. */

const APP_NAME = document.body.dataset.app === 'admin' ? 'ROVIC® Admin' : 'ROVIC®';
const buttons = document.querySelectorAll('[id^="btn-install"]');

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let deferredPrompt = null;

/* Service Worker */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('SW no registrado:', err));
  });
}

function hideButtons() { buttons.forEach((b) => { b.hidden = true; }); }
if (isStandalone()) hideButtons();

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  hideButtons();
});

/* Modal */
const ICON_SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/></svg>';
const ICON_MENU = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>';
const ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 20h14"/></svg>';

function showModal(title, intro, steps) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <h2 id="install-title">${title}</h2>
      <p>${intro}</p>
      <ol class="install-steps">
        ${steps.map(([icon, text]) => `<li>${icon}<span>${text}</span></li>`).join('')}
      </ol>
      <button type="button" class="btn btn-solid btn-block" data-close>Entendido</button>
    </div>`;
  const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop || e.target.hasAttribute('data-close')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(backdrop);
  backdrop.querySelector('[data-close]').focus();
}

async function install() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    return;
  }
  if (isIOS()) {
    showModal(
      `Instalá ${APP_NAME} en tu iPhone`,
      'Abrí esta página en Safari y seguí estos pasos:',
      [
        [ICON_SHARE, 'Tocá el botón <strong>Compartir</strong> (el cuadrado con la flecha hacia arriba) en la barra de Safari.'],
        [ICON_PLUS, 'Deslizá y elegí <strong>Agregar a pantalla de inicio</strong>.'],
        [ICON_DOWNLOAD, 'Tocá <strong>Agregar</strong>. La app aparece en tu pantalla de inicio.']
      ]
    );
    return;
  }
  showModal(
    `Instalá ${APP_NAME}`,
    'Tu navegador no mostró el instalador automático. Probá desde el menú:',
    [
      [ICON_MENU, 'En Chrome o Edge, abrí el <strong>menú</strong> (los tres puntos).'],
      [ICON_DOWNLOAD, 'Elegí <strong>Instalar app</strong> o <strong>Agregar a pantalla de inicio</strong>.']
    ]
  );
}

buttons.forEach((b) => b.addEventListener('click', install));
