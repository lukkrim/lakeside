// The settings sheet: display, sound, place and help, each on its own tab like a game menu.
// Opens from the gear in the panel header or the "," key; closes with Esc, the ×, or a
// click outside. Q / E (or ←/→ on the tab bar) switch tabs. Focus moves into the sheet while
// it's open and back to the gear after.
import { store } from '../core/storage.js';
import { $ } from './dom.js';

let lastFocus = null;
export const settingsOpen = () => !$('settings').hidden;

const tabs = () => [...$('settings').querySelectorAll('[role=tab]')];
let current = tabs().some(t => t.dataset.tab === store.get('settingsTab')) ? store.get('settingsTab') : 'display';

// Visible, usable controls (inactive tabs are inert).
export const usable = el => !!el.offsetParent && !el.closest('[inert]');
const firstControl = () => [...$('pane-' + current).querySelectorAll('.pick, .switch, input, button')].find(usable);

function selectTab(name, focusTab) {
  current = name; store.set('settingsTab', name);
  for (const t of tabs()) {
    const on = t.dataset.tab === name, pane = $(t.getAttribute('aria-controls'));
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    pane.inert = !on;
    pane.classList.toggle('active', on);
  }
  if (focusTab) tabs().find(t => t.dataset.tab === name).focus({ preventScroll: true });
}
const stepTab = (d, focusTab) => {
  const list = tabs(), i = list.findIndex(t => t.dataset.tab === current);
  selectTab(list[(i + d + list.length) % list.length].dataset.tab, focusTab);
};

export function openSettings() {
  if (settingsOpen()) return;
  lastFocus = document.activeElement;
  const el = $('settings');
  el.hidden = false;
  $('settings-btn').setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => {
    el.classList.add('show');
    (firstControl() || tabs().find(t => t.dataset.tab === current))?.focus({ preventScroll: true });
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
  selectTab(current, false);
  $('settings-btn').addEventListener('click', toggleSettings);
  $('settings').querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeSettings));
  for (const t of tabs()) t.addEventListener('click', () => selectTab(t.dataset.tab, true));
  $('settings').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); closeSettings(); return; }
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    // Q / E switch tabs from anywhere in the sheet; ←/→ do it on the tab bar itself
    if (plain && (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E')) {
      e.preventDefault(); e.stopPropagation();
      const onTab = document.activeElement?.getAttribute('role') === 'tab';
      stepTab(e.key.toLowerCase() === 'e' ? 1 : -1, onTab);
      if (!onTab) (firstControl() || tabs().find(t => t.dataset.tab === current)).focus({ preventScroll: true });
      return;
    }
    if (document.activeElement?.getAttribute('role') === 'tab' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault(); stepTab(e.key === 'ArrowRight' ? 1 : -1, true); return;
    }
    if (e.key !== 'Tab') return;
    // keep Tab inside the sheet while it's open
    const f = [...$('settings').querySelectorAll('.sheet button:not([tabindex="-1"]), .sheet input, .sheet .pick, .sheet a')].filter(usable);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}
