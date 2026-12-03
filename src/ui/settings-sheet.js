// The settings sheet: display, sound and help options that are set once and left alone.
// Opens from the gear in the panel header or the "," key; closes with Esc, the ×, or a
// click outside. Focus moves into the sheet while it's open and back to the gear after.
import { $ } from './dom.js';

let lastFocus = null;
export const settingsOpen = () => !$('settings').hidden;

export function openSettings() {
  if (settingsOpen()) return;
  lastFocus = document.activeElement;
  const el = $('settings');
  el.hidden = false;
  $('settings-btn').setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => {
    el.classList.add('show');
    (el.querySelector('.sheet .pick') || el.querySelector('.sheet button'))?.focus({ preventScroll: true });
  });
}

export function closeSettings() {
  if (!settingsOpen()) return;
  const el = $('settings');
  el.classList.remove('show');
  $('settings-btn').setAttribute('aria-expanded', 'false');
  setTimeout(() => { el.hidden = true; }, 220);
  (lastFocus && document.contains(lastFocus) ? lastFocus : $('settings-btn')).focus({ preventScroll: true });
}

export const toggleSettings = () => (settingsOpen() ? closeSettings() : openSettings());

export function bindSettings() {
  $('settings-btn').addEventListener('click', toggleSettings);
  $('settings').querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeSettings));
  // keep Tab inside the sheet while it's open
  $('settings').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); closeSettings(); return; }
    if (e.key !== 'Tab') return;
    const f = [...$('settings').querySelectorAll('.sheet button:not([tabindex="-1"]), .sheet input, .sheet .pick')].filter(x => !x.hidden && x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}
