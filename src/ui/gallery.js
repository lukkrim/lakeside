// The gallery: the built-in scenes first, then the visitor's own photos, then "+" to add one.
// Opens from the scene row in the panel or the G key. Photos can also be dropped anywhere on
// the page or pasted. Thumbnails are drawn as dots / ASCII to match the current style.
import { ui } from '../state/settings.js';
import { listPhotos, importPhoto, deletePhoto, MAX_PHOTOS, GalleryFull, Unreadable } from '../scenes/photo/store.js';
import { showScene, LAKE, scene, isPhoto, BUILTIN, isBuiltin, builtinName } from '../scenes/index.js';
import { drawThumb } from '../scenes/photo/thumbs.js';
import { toast } from './hud.js';
import { $ } from './dom.js';

let lastFocus = null;
export const galleryOpen = () => !$('gallery').hidden;

// Decoded thumbnail sources, kept for the visit.
const thumbs = new Map();
// (built-in scenes' thumbnails are fetched the first time the gallery opens, not on every visit)
const builtinImgs = new Map();
const builtinThumb = b => {
  if (!builtinImgs.has(b.id)) builtinImgs.set(b.id, new Promise(res => {
    const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null);
    img.src = b.thumb; // each scene's folder has its thumb.jpg
  }));
  return builtinImgs.get(b.id);
};
async function thumbOf(rec) {
  if (!thumbs.has(rec.id)) thumbs.set(rec.id, createImageBitmap(rec.thumb).catch(() => null));
  return thumbs.get(rec.id);
}

const pretty = rec => rec.name || 'photo';

function tile(id, name, src, frame) {
  const t = document.createElement('div');
  t.className = 'g-tile'; t.dataset.id = id;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'g-pick';
  b.setAttribute('aria-pressed', String(id === ui.scene));
  b.innerHTML = '<canvas aria-hidden="true"></canvas><span class="g-name"></span>';
  b.querySelector('.g-name').textContent = name;
  b.setAttribute('aria-label', isBuiltin(id) ? `${name} (${BUILTIN.find(x => x.id === id).blurb})` : `photo: ${name}`);
  b.addEventListener('click', () => pick(id));
  t.append(b);
  // drawn once the tile is in the page, so it knows its size
  requestAnimationFrame(async () => { const s = await src; if (s) drawThumb(b.firstChild, s, frame, ui.mode); });
  if (!isBuiltin(id)) {
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'g-del'; d.textContent = '×';
    d.setAttribute('aria-label', `delete ${name}`); d.title = 'Delete this photo';
    d.addEventListener('click', e => { e.stopPropagation(); askDelete(d, id); });
    d.addEventListener('blur', () => unconfirm(d));
    t.append(d);
  }
  return t;
}

async function render(focusId) {
  const photos = await listPhotos(), grid = $('g-grid');
  grid.replaceChildren(
    ...BUILTIN.map(b => tile(b.id, b.name, builtinThumb(b), null)),
    ...photos.map(r => tile(r.id, pretty(r), thumbOf(r), r.frame)),
  );
  if (photos.length < MAX_PHOTOS) {
    const t = document.createElement('div'); t.className = 'g-tile g-add';
    t.innerHTML = '<button type="button" class="g-pick" aria-label="add a photo"><span class="g-plus" aria-hidden="true">+</span><span class="g-name">add a photo</span></button>';
    t.firstChild.addEventListener('click', () => $('g-file').click());
    grid.append(t);
  }
  $('g-count').textContent = photos.length ? `· ${photos.length} / ${MAX_PHOTOS}` : '';
  const f = focusId && grid.querySelector(`[data-id="${focusId}"] .g-pick`);
  if (f) f.focus({ preventScroll: true });
}

async function pick(id) {
  closeGallery();
  if (id !== ui.scene) await showScene(id);
}

// Delete asks once: the × turns into "delete?" for a few seconds.
function unconfirm(d) { clearTimeout(d._t); d.classList.remove('confirm'); d.textContent = '×'; }
async function askDelete(d, id) {
  if (!d.classList.contains('confirm')) {
    d.classList.add('confirm'); d.textContent = 'delete?';
    clearTimeout(d._t); d._t = setTimeout(() => unconfirm(d), 3500);
    return;
  }
  const tiles = [...$('g-grid').querySelectorAll('.g-tile')], i = tiles.findIndex(t => t.dataset.id === id);
  const next = tiles[i + 1]?.dataset.id || tiles[i - 1]?.dataset.id;
  await deletePhoto(id); thumbs.delete(id);
  if (ui.scene === id) await showScene(LAKE);
  await render(next || LAKE);
  toast('photo deleted');
}

// Add photos (file picker, drop or paste). The last one added is shown.
let busy = false;
export async function addPhotos(files) {
  const imgs = [...files].filter(f => /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|avif|gif)$/i.test(f.name || ''));
  if (!imgs.length) { toast('that isn’t a photo the browser can read'); return; }
  if (busy) return;
  busy = true; $('g-grid').querySelector('.g-add')?.classList.add('busy');
  let last = null;
  for (const f of imgs) {
    try { last = await importPhoto(f); }
    catch (e) {
      if (e instanceof GalleryFull) { toast(`the gallery is full (${MAX_PHOTOS}). delete a photo to add another`, 4000); break; }
      toast(e instanceof Unreadable ? `couldn’t read ${f.name || 'that file'}. try a JPEG or PNG` : 'couldn’t add that photo', 4000);
    }
  }
  busy = false;
  if (!last) { if (galleryOpen()) render(); return; }
  closeGallery();
  showScene(last.id);
}

export function openGallery() {
  if (galleryOpen()) return;
  lastFocus = document.activeElement;
  const el = $('gallery');
  el.hidden = false;
  $('gallery-btn').setAttribute('aria-expanded', 'true');
  render(ui.scene);
  requestAnimationFrame(() => el.classList.add('show'));
}
export function closeGallery() {
  if (!galleryOpen()) return;
  const el = $('gallery');
  el.classList.remove('show');
  $('gallery-btn').setAttribute('aria-expanded', 'false');
  setTimeout(() => { if (!el.classList.contains('show')) el.hidden = true; }, 220);
  (lastFocus && document.contains(lastFocus) ? lastFocus : $('gallery-btn')).focus({ preventScroll: true });
}
export const toggleGallery = () => (galleryOpen() ? closeGallery() : openGallery());

// Arrow keys move around the grid; Delete / Backspace starts deleting the focused photo.
function onKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); closeGallery(); return; }
  const picks = [...$('g-grid').querySelectorAll('.g-pick')], i = picks.indexOf(document.activeElement);
  if (i >= 0) {
    const cols = getComputedStyle($('g-grid')).gridTemplateColumns.split(' ').length;
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); picks[Math.min(picks.length - 1, Math.max(0, i + d))].focus(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const del = picks[i].parentElement.querySelector('.g-del');
      if (del) { e.preventDefault(); del.focus(); del.click(); }
      return;
    }
  }
  if (e.key !== 'Tab') return;
  const f = [...$('gallery').querySelectorAll('.sheet button')].filter(b => b.offsetParent);
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

export function bindGallery() {
  $('gallery-btn').addEventListener('click', toggleGallery);
  $('gallery').querySelectorAll('[data-gclose]').forEach(el => el.addEventListener('click', closeGallery));
  $('gallery').addEventListener('keydown', onKey);
  $('g-file').addEventListener('change', e => { const fs = e.target.files; if (fs && fs.length) addPhotos(fs); e.target.value = ''; });

  // drop a photo anywhere on the page
  let depth = 0;
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; $('drop').classList.add('show'); });
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) $('drop').classList.remove('show'); });
  window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); depth = 0; $('drop').classList.remove('show');
    addPhotos(e.dataTransfer.files);
  });
  // or paste one
  window.addEventListener('paste', e => {
    const fs = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
    if (fs.length) { e.preventDefault(); addPhotos(fs); }
  });
}

// The name the panel shows for the current scene.
export const sceneName = () => (scene.rec ? pretty(scene.rec) : isPhoto() ? 'loading…' : builtinName(ui.scene));
