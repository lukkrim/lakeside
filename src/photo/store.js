// The visitor's own photos, kept in this browser (IndexedDB) and never uploaded anywhere.
// Each visitor's browser has its own gallery. Photos are shrunk on the way in (2048 px on the
// long side is far more than the dot grid needs) and get a small copy for gallery thumbnails.
//
// If the browser won't let us store anything (some private windows), photos still work for
// this visit; they just aren't there next time.

export const MAX_PHOTOS = 20;
const MAX_EDGE = 2048, THUMB_EDGE = 360;

let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no indexedDB'));
    const r = indexedDB.open('lakeside', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(e => { dbP = Promise.resolve(null); return null; });
  return dbP;
}
function tx(mode, fn) {
  return db().then(d => d && new Promise((res, rej) => {
    const t = d.transaction('photos', mode), s = t.objectStore('photos'), r = fn(s);
    t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}

// In-memory copy of every record; IndexedDB is where they persist.
const mem = new Map();
let loaded = null;
export function listPhotos() {
  if (!loaded) loaded = tx('readonly', s => s.getAll())
    .then(all => { for (const r of all || []) mem.set(r.id, r); })
    .catch(() => {});
  return loaded.then(() => [...mem.values()].sort((a, b) => a.added - b.added));
}
export const getPhoto = id => listPhotos().then(() => mem.get(id) || null);
export function savePhoto(rec) { mem.set(rec.id, rec); return tx('readwrite', s => s.put(rec)).catch(() => {}); }
export function deletePhoto(id) { mem.delete(id); return tx('readwrite', s => s.delete(id)).catch(() => {}); }

// Decode any image the browser can read, the right way up (phone photos store their rotation
// separately, and createImageBitmap applies it).
async function decode(file) {
  try { return await createImageBitmap(file); } catch (e) { /* fall back to <img>, e.g. HEIC in Safari */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}
const sizeOf = img => [img.width || img.naturalWidth, img.height || img.naturalHeight];

function shrink(img, edge, quality) {
  const [w, h] = sizeOf(img), k = Math.min(1, edge / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d');
  x.fillStyle = '#050706'; x.fillRect(0, 0, c.width, c.height); // transparent PNGs sit on the page colour
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res({ blob: b, w: c.width, h: c.height, canvas: c }), 'image/jpeg', quality));
}

// A colour for the panel accent: the photo's most vivid common colour, brightened.
function accentOf(canvas) {
  const s = document.createElement('canvas'); s.width = 12; s.height = 12;
  const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0, 12, 12);
  const d = x.getImageData(0, 0, 12, 12).data;
  let best = null, score = -1;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sc = (mx - mn) * (0.3 + mx);
    if (sc > score) { score = sc; best = [r, g, b]; }
  }
  const mx = Math.max(...best, 0.01), k = 0.85 / mx; // lift so it reads on the dark panel
  const c = best.map(v => Math.min(1, v * k * 0.8 + 0.18));
  return '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}

export class GalleryFull extends Error {}
export class Unreadable extends Error {}

export async function importPhoto(file) {
  const all = await listPhotos();
  if (all.length >= MAX_PHOTOS) throw new GalleryFull();
  let img;
  try { img = await decode(file); } catch (e) { throw new Unreadable(); }
  const big = await shrink(img, MAX_EDGE, 0.9), small = await shrink(img, THUMB_EDGE, 0.85);
  if (img.close) img.close();
  if (!big.blob || !small.blob) throw new Unreadable();
  const name = (file.name || 'photo').replace(/\.[^.]+$/, '').slice(0, 40) || 'photo';
  const rec = {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name, added: Date.now(), w: big.w, h: big.h,
    blob: big.blob, thumb: small.blob, accent: accentOf(small.canvas),
    frame: { fit: false, x: 0.5, y: 0.5, zoom: 1 },
  };
  await savePhoto(rec);
  // ask the browser not to clear the gallery when space runs low (it may say no; that's fine)
  try { navigator.storage?.persist?.(); } catch (e) { /* not supported */ }
  return rec;
}
