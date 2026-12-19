/* ROVIC® | lógica de la Tienda */
import { db, FIREBASE_READY, WHATSAPP_NUMBER } from './firebase-config.js';
import { collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const LETTER_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const NUMBER_SIZES = ['38', '40', '42', '44', '46', '48'];
const SIZES = [...LETTER_SIZES, ...NUMBER_SIZES];

const CART_KEY = 'rovic-cart-v1';
const WA_CONSULTA_TEXT = 'Hola ROVIC®! Quiero hacer una consulta.';
const LOGO_SM = '/icons/store-192.png?v=6';
const LOGO_LG = '/icons/store-512.png?v=6';

/* ---------- Utilidades ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const finalPrice = (p) => Math.round(Number(p.price) * (1 - (Number(p.discount) || 0) / 100));
const stamp = (p) => p.createdAt?.toMillis?.() ?? 0;
const hasStock = (p) => SIZES.some((s) => p.sizes?.[s]);

/* URL oficial de WhatsApp armada con WHATSAPP_NUMBER de firebase-config.js */
function buildWaUrl(text = WA_CONSULTA_TEXT) {
  const cleanNumber = String(WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
  if (!cleanNumber) return `https://wa.me/?text=${encodeURIComponent(text)}`;
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(text)}`;
}

function wireWhatsAppLinks() {
  const url = buildWaUrl(WA_CONSULTA_TEXT);
  document.querySelectorAll('[data-wa-link]').forEach((el) => {
    el.setAttribute('href', url);
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener');
  });
}

/* Cloudinary: pide la foto ya recortada 4:5 y optimizada */
function img(url, w = 800) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', `/upload/c_fill,g_auto,ar_4:5,w_${w},f_auto,q_auto/`);
  }
  return url;
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

/* ---------- Estado ---------- */
const state = {
  products: [],
  category: 'all',
  search: '',
  mode: 'all', // 'all' | 'new' | 'sale'
  cart: loadCart()
};

function loadCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
}
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch { /* modo privado */ }
}

/* Productos de ejemplo mientras no se configure Firebase */
const DEMO = [
  { id: 'd1', name: 'Remera Oversize Black', category: 'Remeras', price: 25000, discount: 0, sizes: { S: true, M: true, L: true, XL: true }, images: [], active: true, isNew: true },
  { id: 'd2', name: 'Buzo Canguro Heavy', category: 'Buzos', price: 62000, discount: 15, sizes: { S: false, M: true, L: true, XL: true }, images: [], active: true, isNew: true },
  { id: 'd3', name: 'Cargo Utility', category: 'Pantalones', price: 54000, discount: 0, sizes: { S: true, M: true, L: false, XL: false }, images: [], active: true, isNew: false },
  { id: 'd4', name: 'Gorra Trucker ROVIC', category: 'Accesorios', price: 18000, discount: 10, sizes: { S: false, M: false, L: false, XL: false }, images: [], active: true, isNew: false }
];

/* ---------- Carrusel Hero de 3 pósters ---------- */
const heroCarousel = $('#hero-carousel');
const heroTrack = $('#hero-track');
const heroDots = [...document.querySelectorAll('.hero-dot')];
const heroSlides = [...document.querySelectorAll('.hero-slide')];
const heroPrev = $('#hero-prev');
const heroNext = $('#hero-next');
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let heroIdx = 0;
let heroTimer = null;
let pointerStartX = null;

function goToSlide(index, resetTimer = true) {
  const total = heroSlides.length;
  if (!total) return;
  heroIdx = ((index % total) + total) % total;
  heroTrack.style.transform = `translate3d(-${heroIdx * 100}%, 0, 0)`;
  heroDots.forEach((dot, i) => {
    const active = i === heroIdx;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-selected', String(active));
  });
  heroSlides.forEach((slide, i) => {
    slide.setAttribute('aria-hidden', String(i !== heroIdx));
  });
  if (resetTimer) startHeroAuto();
}

function stopHeroAuto() {
  if (heroTimer) {
    clearInterval(heroTimer);
    heroTimer = null;
  }
}

function startHeroAuto() {
  stopHeroAuto();
  if (prefersReduced || heroSlides.length < 2) return;
  heroTimer = setInterval(() => {
    if (!document.hidden) goToSlide(heroIdx + 1, false);
  }, 5500);
}

heroDots.forEach((dot) => {
  dot.addEventListener('click', () => goToSlide(Number(dot.dataset.slide)));
});
heroPrev?.addEventListener('click', () => goToSlide(heroIdx - 1));
heroNext?.addEventListener('click', () => goToSlide(heroIdx + 1));

heroCarousel?.addEventListener('mouseenter', stopHeroAuto);
heroCarousel?.addEventListener('mouseleave', startHeroAuto);
heroCarousel?.addEventListener('focusin', stopHeroAuto);
heroCarousel?.addEventListener('focusout', startHeroAuto);

heroCarousel?.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, a')) return;
  pointerStartX = e.clientX;
});
heroCarousel?.addEventListener('pointerup', (e) => {
  if (pointerStartX === null) return;
  const dx = e.clientX - pointerStartX;
  pointerStartX = null;
  if (Math.abs(dx) > 45) goToSlide(heroIdx + (dx < 0 ? 1 : -1));
});
heroCarousel?.addEventListener('pointercancel', () => { pointerStartX = null; });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopHeroAuto();
  else startHeroAuto();
});

/* Coloca automáticamente fotos reales de Firestore en los 3 pósters (con fallback al logo R) */
function hydrateHeroPosters() {
  const withImg = activeCatalog()
    .filter((p) => Array.isArray(p.images) && p.images[0])
    .sort((a, b) => stamp(b) - stamp(a));

  if (!withImg.length) return;

  const used = new Set();
  const pick = (fn) => {
    const found = withImg.find((p) => !used.has(p.id) && fn(p));
    if (found) { used.add(found.id); return found; }
    return null;
  };

  const picks = [
    pick((p) => p.isNew) || pick(() => true),
    pick((p) => /bermuda|pantalon|cargo/.test(norm(`${p.category} ${p.name}`))) || pick(() => true),
    pick((p) => Number(p.discount) > 0) || pick(() => true)
  ];

  const tags = ['DROP 2026', '38 — 48', 'SALE %'];

  picks.forEach((p, idx) => {
    const slot = $(`[data-poster-slot="${idx}"]`);
    if (!slot || !p) return;

    const card = document.createElement('div');
    card.className = 'poster-photo-card';
    const photo = document.createElement('img');
    photo.src = img(p.images[0], 700);
    photo.alt = p.name || 'ROVIC®';
    photo.loading = idx === 0 ? 'eager' : 'lazy';
    photo.addEventListener('error', () => {
      slot.innerHTML = `<div class="poster-mark-stage"><img class="poster-fallback-mark" src="${LOGO_LG}" alt=""><span class="poster-tag">${tags[idx]}</span></div>`;
    });

    const caption = document.createElement('div');
    caption.className = 'poster-photo-caption';
    caption.innerHTML = `<span>${esc(p.name)}</span><strong>${fmt(finalPrice(p))}</strong>`;

    card.appendChild(photo);
    card.appendChild(caption);
    slot.innerHTML = '';
    slot.appendChild(card);
  });
}

/* ---------- Catálogo ---------- */
function activeCatalog() {
  return state.products.filter((p) => p.active !== false);
}

function getActiveCategories() {
  return [...new Set(activeCatalog().map((p) => p.category).filter(Boolean))].sort();
}

function findMatchingCategory(candidates) {
  const cats = getActiveCategories();
  for (const raw of candidates) {
    const target = norm(raw);
    if (!target) continue;
    const exact = cats.find((c) => norm(c) === target);
    if (exact) return exact;
    const partial = cats.find((c) => norm(c).includes(target) || target.includes(norm(c)));
    if (partial) return partial;
  }
  return null;
}

function visibleProducts() {
  let list = activeCatalog();
  if (state.category !== 'all') list = list.filter((p) => p.category === state.category);
  if (state.search) {
    const q = norm(state.search);
    list = list.filter((p) => norm(`${p.name} ${p.category} ${p.description}`).includes(q));
  }
  list.sort((a, b) => stamp(b) - stamp(a));
  if (state.mode === 'new') {
    const flagged = list.filter((p) => p.isNew);
    list = flagged.length ? flagged : list.slice(0, 8);
  } else if (state.mode === 'sale') {
    list = list.filter((p) => Number(p.discount) > 0);
  }
  return list;
}

function renderCategories() {
  const cats = getActiveCategories();
  if (state.category !== 'all' && !cats.includes(state.category)) state.category = 'all';
  const all = ['all', ...cats];
  $('#categories').innerHTML = all.map((c) =>
    `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${state.category === c && state.mode === 'all'}">${c === 'all' ? 'Todo' : esc(c)}</button>`
  ).join('');
}

function updateActiveFilterBadge() {
  const badge = $('#active-filter');
  if (!badge) return;
  const parts = [];
  if (state.mode === 'new') parts.push('Nuevos ingresos');
  if (state.mode === 'sale') parts.push('Ofertas');
  if (state.category !== 'all') parts.push(state.category);
  if (state.search) parts.push(`"${state.search}"`);
  if (!parts.length) {
    badge.hidden = true;
    badge.textContent = '';
    return;
  }
  badge.hidden = false;
  badge.textContent = `${parts.join(' · ')} ×`;
  badge.setAttribute('aria-label', `Limpiar filtro: ${parts.join(', ')}`);
}

function cardHTML(p) {
  const price = finalPrice(p);
  const onSale = Number(p.discount) > 0;
  const soldOut = !hasStock(p);
  const [main, alt] = p.images || [];
  const media = main
    ? `<img src="${esc(img(main))}" alt="${esc(p.name)}" loading="lazy">${alt ? `<img class="alt" src="${esc(img(alt))}" alt="" loading="lazy">` : ''}`
    : `<div class="card-noimg"><img src="${LOGO_SM}" alt="ROVIC®" loading="lazy"><span>ROVIC®</span></div>`;
  const badge = soldOut ? '<span class="badge soldout">Agotado</span>' : onSale ? `<span class="badge">-${Number(p.discount)}%</span>` : '';
  const isNew = p.isNew && !soldOut ? '<span class="badge new">Nuevo</span>' : '';
  const isNumeric = NUMBER_SIZES.some((s) => p.sizes?.[s]);
  const activeGroup = isNumeric ? NUMBER_SIZES : LETTER_SIZES;
  const sizes = activeGroup.map((s) => `<button type="button" class="size-btn" data-size="${s}" ${p.sizes?.[s] ? '' : 'disabled'} aria-label="Talle ${s}${p.sizes?.[s] ? '' : ', agotado'}">${s}</button>`).join('');

  return `
    <article class="card" data-id="${esc(p.id)}">
      <div class="card-media">${media}${badge}${isNew}</div>
      <div class="card-body">
        <h3 class="card-title">${esc(p.name)}</h3>
        <p class="card-price"><span class="now">${fmt(price)}</span>${onSale ? `<s class="was">${fmt(p.price)}</s>` : ''}</p>
        <div class="sizes" role="group" aria-label="Elegí tu talle">${sizes}</div>
        <button type="button" class="btn btn-outline add-btn" ${soldOut ? 'disabled' : ''}>${soldOut ? 'Agotado' : 'Agregar al carrito'}</button>
      </div>
    </article>`;
}

function renderGrid() {
  const list = visibleProducts();
  let title = 'Colección';
  if (state.mode === 'new') title = 'Nuevos ingresos';
  else if (state.mode === 'sale') title = 'Ofertas';
  else if (state.category !== 'all') title = state.category;
  $('#shop-title').textContent = title;
  $('#grid').innerHTML = list.map(cardHTML).join('');
  $('#empty').hidden = list.length > 0;
  updateActiveFilterBadge();
}

function resetAllFilters() {
  state.mode = 'all';
  state.category = 'all';
  state.search = '';
  $('#search').value = '';
  renderCategories();
  renderGrid();
}

/* Aplica filtros disparados desde el Mega Menu, Carrusel, Header o Menú móvil */
function applyNavFilter(el) {
  const mode = el.dataset.navMode || 'all';
  const rawCat = el.dataset.navCat || '';
  const rawCats = el.dataset.navCats ? el.dataset.navCats.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const rawQuery = (el.dataset.navQ || '').trim();

  state.mode = mode;

  if (rawCat === 'all' && !rawCats.length) {
    state.category = 'all';
    state.search = rawQuery;
  } else {
    const candidates = rawCat ? [rawCat, ...rawCats] : rawCats;
    const matchedCat = findMatchingCategory(candidates);

    if (matchedCat && rawQuery) {
      const q = norm(rawQuery);
      const hasInCat = activeCatalog().some(
        (p) => p.category === matchedCat && norm(`${p.name} ${p.category} ${p.description}`).includes(q)
      );
      if (hasInCat) {
        state.category = matchedCat;
        state.search = rawQuery;
      } else {
        const hasGlobal = activeCatalog().some(
          (p) => norm(`${p.name} ${p.category} ${p.description}`).includes(q)
        );
        if (hasGlobal) {
          state.category = 'all';
          state.search = rawQuery;
        } else {
          state.category = matchedCat;
          state.search = rawQuery;
        }
      }
    } else if (matchedCat) {
      state.category = matchedCat;
      state.search = '';
    } else {
      state.category = 'all';
      state.search = rawQuery || rawCat || rawCats[0] || '';
    }
  }

  $('#search').value = state.search;
  renderCategories();
  renderGrid();
  closeMegaMenu(true);
  closeMobileNav();
  $('#coleccion').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Mega Menu (desktop) ---------- */
const megaTrigger = $('#mega-trigger');
const megaMenu = $('#mega-menu');
const megaBackdrop = $('#mega-backdrop');
const headerEl = $('#site-header');
let megaCloseTimer = null;

function isDesktopNav() {
  return window.matchMedia('(min-width: 1024px)').matches;
}

function openMegaMenu() {
  clearTimeout(megaCloseTimer);
  if (!isDesktopNav()) return;
  megaMenu.inert = false;
  megaMenu.classList.add('open');
  megaBackdrop.hidden = false;
  megaTrigger.setAttribute('aria-expanded', 'true');
}

function closeMegaMenu(immediate = false) {
  clearTimeout(megaCloseTimer);
  const run = () => {
    megaMenu.classList.remove('open');
    megaMenu.inert = true;
    megaBackdrop.hidden = true;
    megaTrigger.setAttribute('aria-expanded', 'false');
  };
  if (immediate) run();
  else megaCloseTimer = setTimeout(run, 150);
}

megaTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  if (megaMenu.classList.contains('open')) closeMegaMenu(true);
  else openMegaMenu();
});

headerEl.addEventListener('mouseleave', () => {
  if (megaMenu.classList.contains('open')) closeMegaMenu(false);
});
megaTrigger.addEventListener('mouseenter', () => {
  if (window.matchMedia('(hover: hover) and (min-width: 1024px)').matches) openMegaMenu();
});
megaMenu.addEventListener('mouseenter', () => clearTimeout(megaCloseTimer));
megaBackdrop.addEventListener('click', () => closeMegaMenu(true));

/* ---------- Menú hamburguesa (móvil) ---------- */
const btnMenu = $('#btn-menu');
const mobileNav = $('#mobile-nav');
const mobileNavClose = $('#mobile-nav-close');
const navOverlay = $('#nav-overlay');

function openMobileNav() {
  closeMegaMenu(true);
  mobileNav.inert = false;
  mobileNav.classList.add('open');
  navOverlay.hidden = false;
  btnMenu.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
  mobileNavClose.focus();
}

function closeMobileNav() {
  if (!mobileNav.classList.contains('open')) return;
  mobileNav.classList.remove('open');
  mobileNav.inert = true;
  navOverlay.hidden = true;
  btnMenu.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
}

btnMenu.addEventListener('click', () => {
  if (mobileNav.classList.contains('open')) closeMobileNav();
  else openMobileNav();
});
mobileNavClose.addEventListener('click', closeMobileNav);
navOverlay.addEventListener('click', closeMobileNav);
window.addEventListener('resize', () => {
  if (isDesktopNav()) closeMobileNav();
  else closeMegaMenu(true);
});

/* ---------- Modales (Cómo comprar / Preguntas frecuentes) ---------- */
const infoModal = $('#info-modal');
const infoModalEyebrow = $('#info-modal-eyebrow');
const infoModalTitle = $('#info-modal-title');
const infoModalBody = $('#info-modal-body');
const infoModalClose = $('#info-modal-close');

function openInfoModal(type) {
  closeMegaMenu(true);
  closeMobileNav();

  if (type === 'comprar') {
    infoModalEyebrow.textContent = 'GUÍA DE COMPRA';
    infoModalTitle.textContent = 'Cómo comprar';
    infoModalBody.innerHTML = `
      <ol class="steps-list">
        <li class="step-card">
          <span class="step-badge">01</span>
          <div>
            <strong>Elegí tus prendas</strong>
            <p>Navegá la colección desde el menú o usá el buscador para encontrar tu estilo.</p>
          </div>
        </li>
        <li class="step-card">
          <span class="step-badge">02</span>
          <div>
            <strong>Seleccioná tu talle</strong>
            <p>Contamos con talles en letras (S a XXL) y numéricos (38 al 48) según cada prenda.</p>
          </div>
        </li>
        <li class="step-card">
          <span class="step-badge">03</span>
          <div>
            <strong>Agregá al carrito</strong>
            <p>Tocá <em>Agregar al carrito</em> y revisá cantidades y total en el panel superior derecho.</p>
          </div>
        </li>
        <li class="step-card">
          <span class="step-badge">04</span>
          <div>
            <strong>Finalizá por WhatsApp</strong>
            <p>Tocá <em>Finalizar por WhatsApp</em>. Se abre nuestro chat con tu pedido listo para coordinar pago y envío.</p>
          </div>
        </li>
      </ol>`;
  } else {
    infoModalEyebrow.textContent = 'AYUDA RÁPIDA';
    infoModalTitle.textContent = 'Preguntas frecuentes';
    infoModalBody.innerHTML = `
      <div class="faq-list">
        <details class="faq-item" open>
          <summary><span>¿Qué medios de pago aceptan?</span><span class="faq-toggle" aria-hidden="true"></span></summary>
          <div class="faq-answer"><p>Aceptamos transferencia bancaria, Mercado Pago y efectivo. Consultanos por WhatsApp para coordinar el pago de tu pedido.</p></div>
        </details>
        <details class="faq-item">
          <summary><span>¿Hacen envíos?</span><span class="faq-toggle" aria-hidden="true"></span></summary>
          <div class="faq-answer"><p>Sí, coordinamos envíos por motomandado en el día y despachos por correo a todo el país directo por WhatsApp.</p></div>
        </details>
        <details class="faq-item">
          <summary><span>¿Cómo elijo mi talle?</span><span class="faq-toggle" aria-hidden="true"></span></summary>
          <div class="faq-answer"><p>Trabajamos talles S a XXL en prendas superiores y 38 a 48 en bermudas y pantalones. Si tenés dudas entre dos talles, escribinos y te asesoramos.</p></div>
        </details>
        <details class="faq-item">
          <summary><span>¿Las prendas tienen cambio?</span><span class="faq-toggle" aria-hidden="true"></span></summary>
          <div class="faq-answer"><p>Sí, dentro de los 10 días de recibida la prenda, siempre que esté sin uso y con su etiqueta original.</p></div>
        </details>
        <details class="faq-item">
          <summary><span>¿Cómo se confirma mi compra?</span><span class="faq-toggle" aria-hidden="true"></span></summary>
          <div class="faq-answer"><p>Cuando tocás <em>Finalizar por WhatsApp</em>, nos llega el detalle con prendas, talles y total para confirmar stock y entrega al instante.</p></div>
        </details>
      </div>`;
  }

  wireWhatsAppLinks();
  if (!infoModal.open) infoModal.showModal();
}

window.openInfoModal = openInfoModal;

infoModalClose.addEventListener('click', () => infoModal.close());
infoModal.addEventListener('click', (e) => {
  if (e.target === infoModal) infoModal.close();
});

/* Delegación global para filtros de navegación y disparadores de modales */
document.addEventListener('click', (e) => {
  const navBtn = e.target.closest('[data-nav-cat], [data-nav-cats], [data-nav-mode]');
  if (navBtn) {
    e.preventDefault();
    applyNavFilter(navBtn);
    return;
  }
  const modalBtn = e.target.closest('[data-open-modal]');
  if (modalBtn) {
    openInfoModal(modalBtn.dataset.openModal);
  }
});

/* ---------- Carrito ---------- */
const cartEl = $('#cart');
const overlay = $('#cart-overlay');

function openCart() {
  closeMegaMenu(true);
  closeMobileNav();
  cartEl.inert = false;
  cartEl.classList.add('open');
  overlay.hidden = false;
  $('#cart-close').focus();
}
function closeCart() {
  cartEl.classList.remove('open');
  cartEl.inert = true;
  overlay.hidden = true;
}

const cartCount = () => state.cart.reduce((n, i) => n + i.qty, 0);
const cartTotal = () => state.cart.reduce((n, i) => n + i.qty * i.price, 0);

function renderCart() {
  $('#cart-count').textContent = cartCount();
  $('#cart-total').textContent = fmt(cartTotal());
  $('#btn-checkout').disabled = state.cart.length === 0;
  $('#btn-clear').hidden = state.cart.length === 0;
  $('#cart-items').innerHTML = state.cart.map((i, idx) => `
    <li class="cart-item" data-idx="${idx}">
      <div class="cart-thumb">${i.image ? `<img src="${esc(img(i.image, 200))}" alt="">` : ''}</div>
      <div class="cart-info">
        <h3>${esc(i.name)}</h3>
        <p>Talle ${esc(i.size)} &nbsp;|&nbsp; ${fmt(i.price)}</p>
        <div class="qty">
          <button type="button" data-act="dec" aria-label="Quitar una unidad">&minus;</button>
          <span>${i.qty}</span>
          <button type="button" data-act="inc" aria-label="Agregar una unidad">+</button>
        </div>
        <button type="button" class="link-btn cart-remove" data-act="del">Quitar</button>
      </div>
    </li>`).join('');
}

function addToCart(p, size) {
  const found = state.cart.find((i) => i.id === p.id && i.size === size);
  if (found) found.qty += 1;
  else state.cart.push({ id: p.id, name: p.name, size, qty: 1, price: finalPrice(p), image: p.images?.[0] || '' });
  saveCart();
  renderCart();
  toast(`${p.name} (${size}) agregado al carrito`);
}

/* Si cambió un precio o se ocultó un producto, el carrito se corrige solo */
function syncCartWithCatalog() {
  state.cart = state.cart.filter((i) => {
    const p = state.products.find((x) => x.id === i.id);
    if (!p || p.active === false || !p.sizes?.[i.size]) return false;
    i.price = finalPrice(p);
    i.name = p.name;
    return true;
  });
  saveCart();
  renderCart();
}

function checkout() {
  if (!state.cart.length) return;
  const name = $('#customer-name').value.trim();
  const lines = state.cart.map((i) => `${i.qty}x ${i.name} | Talle ${i.size} | ${fmt(i.price * i.qty)}`);
  const text = [
    'Hola ROVIC®! Quiero hacer este pedido:',
    '',
    ...lines,
    '',
    `*Total: ${fmt(cartTotal())}*`,
    name ? `Nombre: ${name}` : ''
  ].filter((l, idx, arr) => l !== '' || (idx > 0 && idx < arr.length - 1)).join('\n');
  const url = buildWaUrl(text);
  const win = window.open(url, '_blank', 'noopener');
  if (!win) window.location.href = url;
}

/* ---------- Eventos de tienda ---------- */
$('#grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const sizeBtn = e.target.closest('.size-btn');
  if (sizeBtn && !sizeBtn.disabled) {
    card.querySelectorAll('.size-btn').forEach((b) => b.classList.toggle('selected', b === sizeBtn));
    card.dataset.size = sizeBtn.dataset.size;
    return;
  }
  if (e.target.closest('.add-btn')) {
    const p = state.products.find((x) => x.id === card.dataset.id);
    if (!p) return;
    if (!card.dataset.size) {
      const box = card.querySelector('.sizes');
      box.classList.remove('needs-size');
      void box.offsetWidth;
      box.classList.add('needs-size');
      toast('Elegí un talle primero', 'error');
      return;
    }
    addToCart(p, card.dataset.size);
  }
});

$('#categories').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  state.category = chip.dataset.cat;
  state.mode = 'all';
  if (state.category === 'all') {
    state.search = '';
    $('#search').value = '';
  }
  renderCategories();
  renderGrid();
});

$('#search').addEventListener('input', (e) => {
  state.search = e.target.value.trim();
  renderGrid();
});

$('#active-filter').addEventListener('click', resetAllFilters);
$('#btn-reset-empty').addEventListener('click', resetAllFilters);

$('#btn-cart').addEventListener('click', openCart);
$('#cart-close').addEventListener('click', closeCart);
overlay.addEventListener('click', closeCart);

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (cartEl.classList.contains('open')) closeCart();
  else if (mobileNav.classList.contains('open')) closeMobileNav();
  else if (megaMenu.classList.contains('open')) closeMegaMenu(true);
});

$('#cart-items').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  const li = e.target.closest('.cart-item');
  if (!btn || !li) return;
  const item = state.cart[Number(li.dataset.idx)];
  if (!item) return;
  if (btn.dataset.act === 'inc') item.qty += 1;
  if (btn.dataset.act === 'dec') item.qty -= 1;
  if (btn.dataset.act === 'del' || item.qty <= 0) state.cart.splice(state.cart.indexOf(item), 1);
  saveCart();
  renderCart();
});
$('#btn-clear').addEventListener('click', () => { state.cart = []; saveCart(); renderCart(); });
$('#btn-checkout').addEventListener('click', checkout);

/* ---------- Carga de productos ---------- */
function setProducts(list) {
  state.products = list;
  renderCategories();
  renderGrid();
  hydrateHeroPosters();
  syncCartWithCatalog();
}

wireWhatsAppLinks();
renderCart();
startHeroAuto();

if (!FIREBASE_READY) {
  console.warn('ROVIC: falta configurar js/firebase-config.js. Mostrando productos de ejemplo.');
  $('#demo-note').hidden = false;
  setProducts(DEMO);
} else {
  onSnapshot(
    collection(db, 'products'),
    (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.error(err);
      toast('No pudimos cargar los productos. Revisá tu conexión.', 'error');
    }
  );
}