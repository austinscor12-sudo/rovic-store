/* ROVIC® | lógica del Panel Admin */
import {
  app, db, FIREBASE_READY, CLOUDINARY_READY, ADMIN_EMAIL,
  CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET
} from './firebase-config.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const LETTER_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const NUMBER_SIZES = ['38', '40', '42', '44', '46', '48'];
const SIZES = [...LETTER_SIZES, ...NUMBER_SIZES];


/* ---------- Utilidades ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const finalPrice = (p) => Math.round(Number(p.price) * (1 - (Number(p.discount) || 0) / 100));
const stamp = (p) => p.createdAt?.toMillis?.() ?? 0;
const thumb = (url) => (url && url.includes('res.cloudinary.com') && url.includes('/upload/'))
  ? url.replace('/upload/', '/upload/c_fill,g_auto,ar_4:5,w_240,f_auto,q_auto/') : url;

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

/* ---------- Estado ---------- */
let products = [];
let editingId = null;
let images = [];
let uploading = false;
let unsubscribe = null;

const viewLogin = $('#view-login');
const viewApp = $('#view-app');
const loginMsg = $('#login-msg');
const btnGoogle = $('#btn-google');

/* ---------- Autenticación ---------- */
let auth = null;

if (!FIREBASE_READY) {
  loginMsg.textContent = 'Falta pegar tus credenciales en js/firebase-config.js.';
  btnGoogle.disabled = true;
} else {
  auth = getAuth(app);

  btnGoogle.addEventListener('click', async () => {
    loginMsg.textContent = '';
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      // En algunos celulares / apps instaladas el popup no funciona: usamos redirección
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(err.code)) {
        signInWithRedirect(auth, provider);
      } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
        loginMsg.textContent = 'No se pudo iniciar sesión. Intentá de nuevo.';
        console.error(err);
      }
    }
  });

  onAuthStateChanged(auth, (user) => {
    if (!user) { showLogin(); return; }
    if (user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      loginMsg.textContent = `La cuenta ${user.email} no tiene acceso a este panel.`;
      signOut(auth);
      return;
    }
    $('#user-email').textContent = user.email;
    viewLogin.hidden = true;
    viewApp.hidden = false;
    startListening();
  });

  $('#btn-logout').addEventListener('click', () => signOut(auth));
}

function showLogin() {
  if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  closeEditor();
  products = [];
  viewApp.hidden = true;
  viewLogin.hidden = false;
}

/* ---------- Lectura en vivo ---------- */
function startListening() {
  if (unsubscribe) return;
  unsubscribe = onSnapshot(
    collection(db, 'products'),
    (snap) => {
      products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      products.sort((a, b) => stamp(b) - stamp(a));
      renderAll();
    },
    (err) => {
      console.error(err);
      toast('No se pudieron leer los productos. Revisá las reglas de Firestore.', 'error');
    }
  );
}

/* ---------- Render ---------- */
function categories() {
  return [...new Set(products.map((p) => p.category).filter(Boolean))].sort();
}

function renderAll() {
  renderStats();
  renderCategoryFilter();
  renderList();
  $('#category-list').innerHTML = categories().map((c) => `<option value="${esc(c)}"></option>`).join('');
}

function renderStats() {
  const visible = products.filter((p) => p.active !== false).length;
  const soldOut = products.filter((p) => !SIZES.some((s) => p.sizes?.[s])).length;
  $('#stats').innerHTML = `
    <div class="stat"><strong>${products.length}</strong><span>Productos</span></div>
    <div class="stat"><strong>${visible}</strong><span>Visibles</span></div>
    <div class="stat"><strong>${soldOut}</strong><span>Sin stock</span></div>`;
}

function renderCategoryFilter() {
  const sel = $('#admin-cat');
  const current = sel.value || 'all';
  sel.innerHTML = '<option value="all">Todas las categorías</option>' +
    categories().map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  sel.value = categories().includes(current) ? current : 'all';
}

function renderList() {
  const q = norm($('#admin-search').value.trim());
  const cat = $('#admin-cat').value;
  const list = products.filter((p) =>
    (cat === 'all' || p.category === cat) && (!q || norm(`${p.name} ${p.category}`).includes(q)));

  $('#admin-empty').hidden = products.length > 0;
    $('#admin-list').innerHTML = list.map((p) => {
    const onSale = Number(p.discount) > 0;
    const visible = p.active !== false;
    const isNumeric = NUMBER_SIZES.some((s) => p.sizes?.[s]);
    const rowSizes = isNumeric ? NUMBER_SIZES : LETTER_SIZES;
    return `
      <article class="row ${visible ? '' : 'is-off'}" data-id="${esc(p.id)}">
        <div class="row-thumb">${p.images?.[0] ? `<img src="${esc(thumb(p.images[0]))}" alt="" loading="lazy">` : ''}</div>
        <div class="row-main">
          <h3>${esc(p.name)}</h3>
          <div class="row-meta">
            <span>${esc(p.category)}</span>
            <span>${fmt(finalPrice(p))}</span>
            ${onSale ? `<span class="was">${fmt(p.price)}</span><span class="off">-${Number(p.discount)}%</span>` : ''}
            ${p.isNew ? '<span>Nuevo ingreso</span>' : ''}
          </div>
          <div class="row-sizes" role="group" aria-label="Stock por talle">
            ${rowSizes.map((s) => `<button type="button" class="size-toggle ${p.sizes?.[s] ? 'on' : ''}" data-act="size" data-size="${s}" aria-pressed="${!!p.sizes?.[s]}" aria-label="Talle ${s}, ${p.sizes?.[s] ? 'con stock' : 'agotado'}">${s}</button>`).join('')}
          </div>
        </div>
        <div class="row-actions">
          <button type="button" class="switch" role="switch" data-act="active" aria-checked="${visible}"><i></i>${visible ? 'Visible' : 'Oculto'}</button>
          <span class="spacer"></span>
          <button type="button" class="btn btn-sm btn-outline" data-act="edit">Editar</button>
          <button type="button" class="btn btn-sm btn-danger" data-act="delete">Eliminar</button>
        </div>
      </article>`;
  }).join('');

}

$('#admin-search').addEventListener('input', renderList);
$('#admin-cat').addEventListener('change', renderList);

/* Acciones rápidas desde la lista */
$('#admin-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  const row = e.target.closest('.row');
  if (!btn || !row) return;
  const p = products.find((x) => x.id === row.dataset.id);
  if (!p) return;
  const ref = doc(db, 'products', p.id);

  try {
    if (btn.dataset.act === 'size') {
      const s = btn.dataset.size;
      await updateDoc(ref, { [`sizes.${s}`]: !p.sizes?.[s] });
    } else if (btn.dataset.act === 'active') {
      await updateDoc(ref, { active: p.active === false });
    } else if (btn.dataset.act === 'edit') {
      openEditor(p);
    } else if (btn.dataset.act === 'delete') {
      await removeProduct(p);
    }
  } catch (err) {
    console.error(err);
    toast('No se pudo guardar el cambio.', 'error');
  }
});

async function removeProduct(p) {
  if (!window.confirm(`¿Eliminar "${p.name}"? Esta acción no se puede deshacer.`)) return;
  await deleteDoc(doc(db, 'products', p.id));
  closeEditor();
  toast('Producto eliminado');
}

/* ---------- Editor ---------- */
const editor = $('#editor');
const editorOverlay = $('#editor-overlay');
const form = $('#product-form');

function openEditor(p = null) {
  editingId = p?.id ?? null;
  images = [...(p?.images ?? [])];
  form.reset();
  $('#editor-title').textContent = p ? 'Editar producto' : 'Nuevo producto';
  $('#btn-delete').hidden = !p;
  $('#upload-status').textContent = '';
  form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));

  if (p) {
    form.elements.name.value = p.name ?? '';
    form.elements.description.value = p.description ?? '';
    form.elements.price.value = p.price ?? '';
    form.elements.discount.value = p.discount ?? 0;
    form.elements.category.value = p.category ?? '';
    form.elements.active.checked = p.active !== false;
    form.elements.isNew.checked = !!p.isNew;
    form.querySelectorAll('input[name="size"]').forEach((c) => { c.checked = !!p.sizes?.[c.value]; });
  }
  renderPreview();
  editor.inert = false;
  editor.classList.add('open');
  editorOverlay.hidden = false;
  form.elements.name.focus();
}

function closeEditor() {
  editor.classList.remove('open');
  editor.inert = true;
  editorOverlay.hidden = true;
  editingId = null;
}

$('#btn-new').addEventListener('click', () => openEditor());
$('#editor-close').addEventListener('click', closeEditor);
$('#btn-cancel').addEventListener('click', closeEditor);
editorOverlay.addEventListener('click', closeEditor);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editor.classList.contains('open')) closeEditor(); });
$('#btn-delete').addEventListener('click', async () => {
  const p = products.find((x) => x.id === editingId);
  if (!p) return;
  try { await removeProduct(p); } catch (err) { console.error(err); toast('No se pudo eliminar.', 'error'); }
});

/* ---------- Fotos (Cloudinary, unsigned preset) ---------- */
function renderPreview() {
  $('#img-preview').innerHTML = images.map((url, i) => `
    <div class="img-item" data-i="${i}">
      <img src="${esc(thumb(url))}" alt="Foto ${i + 1}">
      ${i === 0 ? '<span class="tag">Principal</span>' : '<button type="button" class="main" data-act="main">Hacer principal</button>'}
      <button type="button" class="remove" data-act="remove" aria-label="Quitar foto ${i + 1}">&times;</button>
    </div>`).join('');
}

$('#img-preview').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  const item = e.target.closest('.img-item');
  if (!btn || !item) return;
  const i = Number(item.dataset.i);
  if (btn.dataset.act === 'remove') images.splice(i, 1);
  if (btn.dataset.act === 'main') images.unshift(...images.splice(i, 1));
  renderPreview();
});

/* Reduce la foto del celular (máx. 1600 px) antes de subirla: sube más rápido y cabe en el plan gratis */
async function compress(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.86));
    return blob || file;
  } catch {
    return file;
  }
}

async function uploadToCloudinary(file) {
  const body = new FormData();
  body.append('file', file);
  body.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'Error al subir la imagen');
  return data.secure_url;
}

$('#btn-upload').addEventListener('click', () => {
  if (!CLOUDINARY_READY) {
    toast('Falta configurar Cloudinary en js/firebase-config.js', 'error');
    return;
  }
  $('#f-files').click();
});

$('#f-files').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  uploading = true;
  $('#btn-save').disabled = true;
  const status = $('#upload-status');
  let done = 0;
  for (const file of files) {
    status.textContent = `Subiendo foto ${done + 1} de ${files.length}…`;
    try {
      images.push(await uploadToCloudinary(await compress(file)));
      done += 1;
      renderPreview();
    } catch (err) {
      console.error(err);
      toast(`No se pudo subir ${file.name}: ${err.message}`, 'error');
    }
  }
  status.textContent = done ? `${done} foto${done > 1 ? 's' : ''} subida${done > 1 ? 's' : ''}.` : '';
  uploading = false;
  $('#btn-save').disabled = false;
});

/* ---------- Guardar ---------- */
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (uploading) { toast('Esperá a que terminen de subir las fotos', 'error'); return; }

  const f = form.elements;
  const name = f.name.value.trim();
  const category = f.category.value.trim();
  const price = Number(f.price.value);
  const discount = Math.min(90, Math.max(0, Number(f.discount.value) || 0));

  let ok = true;
  [[f.name, !name], [f.category, !category], [f.price, !(price >= 0) || f.price.value === '']].forEach(([el, bad]) => {
    el.classList.toggle('invalid', bad);
    if (bad) ok = false;
  });
  if (!ok) { toast('Completá nombre, categoría y precio', 'error'); return; }

  const sizes = {};
  SIZES.forEach((s) => { sizes[s] = form.querySelector(`input[name="size"][value="${s}"]`).checked; });

  const data = {
    name,
    description: f.description.value.trim(),
    category,
    price,
    discount,
    sizes,
    images,
    active: f.active.checked,
    isNew: f.isNew.checked,
    updatedAt: serverTimestamp()
  };

  $('#btn-save').disabled = true;
  try {
    if (editingId) {
      await updateDoc(doc(db, 'products', editingId), data);
      toast('Cambios guardados');
    } else {
      await addDoc(collection(db, 'products'), { ...data, createdAt: serverTimestamp() });
      toast('Producto creado');
    }
    closeEditor();
  } catch (err) {
    console.error(err);
    toast('No se pudo guardar. Revisá tu sesión y las reglas de Firestore.', 'error');
  } finally {
    $('#btn-save').disabled = false;
  }
});
