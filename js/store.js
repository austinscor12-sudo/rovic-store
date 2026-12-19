/* ROVIC® | lógica de la Tienda */
import { db, FIREBASE_READY, WHATSAPP_NUMBER } from './firebase-config.js';
import { collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const LETTER_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const NUMBER_SIZES = ['38', '40', '42', '44', '46', '48'];
const SIZES = [...LETTER_SIZES, ...NUMBER_SIZES];

const CART_KEY = 'rovic-cart-v1';

/* ---------- Utilidades ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const finalPrice = (p) => Math.round(Number(p.price) * (1 - (Number(p.discount) || 0) / 100));
const stamp = (p) => p.createdAt?.toMillis?.() ?? 0;
const hasStock = (p) => SIZES.some((s) => p.sizes?.[s]);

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
  mode: 'all', // 'all' | 'new'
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

/* ---------- Catálogo ---------- */
function visibleProducts() {
  let list = state.products.filter((p) => p.active !== false);
  if (state.category !== 'all') list = list.filter((p) => p.category === state.category);
  if (state.search) {
    const q = norm(state.search);
    list = list.filter((p) => norm(`${p.name} ${p.category} ${p.description}`).includes(q));
  }
  list.sort((a, b) => stamp(b) - stamp(a));
  if (state.mode === 'new') {
    const flagged = list.filter((p) => p.isNew);
    list = flagged.length ? flagged : list.slice(0, 8);
  }
  return list;
}

function renderCategories() {
  const cats = [...new Set(state.products.filter((p) => p.active !== false).map((p) => p.category).filter(Boolean))].sort();
  if (state.category !== 'all' && !cats.includes(state.category)) state.category = 'all';
  const all = ['all', ...cats];
  $('#categories').innerHTML = all.map((c) =>
    `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${state.category === c}">${c === 'all' ? 'Todo' : esc(c)}</button>`
  ).join('');
}

function cardHTML(p) {
  const price = finalPrice(p);
  const onSale = Number(p.discount) > 0;
  const soldOut = !hasStock(p);
  const [main, alt] = p.images || [];
  const media = main
    ? `<img src="${esc(img(main))}" alt="${esc(p.name)}" loading="lazy">${alt ? `<img class="alt" src="${esc(img(alt))}" alt="" loading="lazy">` : ''}`
    : '<div class="card-noimg">ROVIC®</div>';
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
  $('#shop-title').textContent = state.mode === 'new' ? 'Nuevos ingresos' : 'Colección';
  $('#grid').innerHTML = list.map(cardHTML).join('');
  $('#empty').hidden = list.length > 0;
}

/* ---------- Carrito ---------- */
const cartEl = $('#cart');
const overlay = $('#cart-overlay');

function openCart() {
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
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  const win = window.open(url, '_blank', 'noopener');
  if (!win) window.location.href = url;
}

/* ---------- Eventos ---------- */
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
      void box.offsetWidth; // reinicia la animación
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
  if (state.category === 'all') state.mode = 'all';
  renderCategories();
  renderGrid();
});

$('#search').addEventListener('input', (e) => { state.search = e.target.value.trim(); renderGrid(); });

$('#btn-coleccion').addEventListener('click', () => {
  state.mode = 'all';
  state.category = 'all';
  renderCategories();
  renderGrid();
});
$('#btn-nuevos').addEventListener('click', () => {
  state.mode = 'new';
  state.category = 'all';
  renderCategories();
  renderGrid();
  $('#coleccion').scrollIntoView({ behavior: 'smooth' });
});

$('#btn-cart').addEventListener('click', openCart);
$('#cart-close').addEventListener('click', closeCart);
overlay.addEventListener('click', closeCart);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCart(); });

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
  syncCartWithCatalog();
}

renderCart();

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
