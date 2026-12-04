// Game-menu style controls for the settings sheet.
//
//  - .pick[data-key]: "‹ value ›" with a row of pips under the value. Arrows (mouse) or
//    ←/→ (keyboard) step through OPTIONS[key], looping round at either end; clicking a pip
//    jumps straight to it.
//  - .switch[data-toggle]: an on/off switch; click, Space/Enter or ←/→ flips it.
//  - ↑/↓ anywhere in the sheet moves between rows, like a game menu.
import { OPTIONS } from '../config/presets.js';
import { ui } from '../state/settings.js';
import { $ } from './dom.js';

const CHEV = d => `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const opts = key => OPTIONS[key].map(o => o[0]);

let labelFor = (key, val, label) => label;
let onBlocked = () => {};

// labeler(key, value, label) lets the panel show extra text, e.g. what "auto" resolved to.
// blocked(key) is called when someone tries to change a picker that's switched off.
export function buildPickers(choose, toggle, labeler, blocked) {
  if (labeler) labelFor = labeler;
  if (blocked) onBlocked = blocked;
  document.querySelectorAll('.pick[data-key]').forEach(pick => {
    const key = pick.dataset.key, list = OPTIONS[key];
    pick.setAttribute('role', 'slider');
    pick.tabIndex = 0;
    pick.setAttribute('aria-valuemin', '0');
    pick.setAttribute('aria-valuemax', String(list.length - 1));
    pick.innerHTML =
      `<button type="button" class="pk-arrow" data-step="-1" tabindex="-1" aria-hidden="true">${CHEV('M6.5 1.5 3 5l3.5 3.5')}</button>` +
      `<span class="pk-val"><span class="pk-text"></span><span class="pk-pips">${list.map((o, i) => `<i data-i="${i}" title="${o[1]}"></i>`).join('')}</span></span>` +
      `<button type="button" class="pk-arrow" data-step="1" tabindex="-1" aria-hidden="true">${CHEV('M3.5 1.5 7 5 3.5 8.5')}</button>`;

    const go = (i, dir) => {
      if (pick.classList.contains('off')) { onBlocked(key); return; }
      const vals = opts(key);
      i = (i + vals.length) % vals.length;              // loop round past either end
      if (vals[i] === ui[key]) return;
      pick.dataset.dir = dir ?? (i > vals.indexOf(ui[key]) ? 1 : -1);
      choose(key, vals[i]);
    };
    const at = () => opts(key).indexOf(ui[key]);
    // keep focus on the control itself so the keys keep working after a mouse click
    pick.addEventListener('mousedown', e => { if (e.target !== pick) { e.preventDefault(); pick.focus({ preventScroll: true }); } });
    pick.addEventListener('click', e => {
      const a = e.target.closest('.pk-arrow'), pip = e.target.closest('.pk-pips i');
      if (a) go(at() + +a.dataset.step, +a.dataset.step);
      else if (pip) go(+pip.dataset.i);
    });
    pick.addEventListener('keydown', e => {
      const n = opts(key).length;
      if (e.key === 'ArrowLeft') go(at() - 1, -1);
      else if (e.key === 'ArrowRight') go(at() + 1, 1);
      else if (e.key === 'Home') go(0, -1);
      else if (e.key === 'End') go(n - 1, 1);
      else if (e.key === ' ' || e.key === 'Enter') go((at() + 1) % n, 1); // cycle, wrapping
      else return;
      e.preventDefault();
    });
  });

  document.querySelectorAll('.switch[data-toggle]').forEach(sw => {
    sw.setAttribute('role', 'switch');
    sw.insertAdjacentHTML('afterbegin', '<span class="sw-state"></span><span class="sw-track"><span class="sw-knob"></span></span>');
    sw.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); toggle(sw.dataset.toggle); }
    });
  });

  // clicking a row's name works the control too, like a <label>
  document.querySelectorAll('.opt').forEach(row => row.querySelector('.opt-name')?.addEventListener('click', () => {
    const c = row.querySelector('.pick, .switch, input');
    if (c?.matches('.switch')) c.click();
    c?.focus({ preventScroll: true });
  }));

  // volume sliders: filled up to the knob, with the number beside them
  document.querySelectorAll('input.vol').forEach(vol => {
    const out = vol.parentElement.querySelector('.vol-val');
    const paint = () => { vol.style.setProperty('--v', `${Math.round(vol.value * 100)}%`); out.textContent = Math.round(vol.value * 100); };
    vol.addEventListener('input', paint); paint();
    // ←/→ in steps of 5%, not the range's 1%
    vol.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 0.05 : e.key === 'ArrowLeft' ? -0.05 : 0;
      if (!d) return;
      e.preventDefault();
      vol.value = Math.min(1, Math.max(0, Math.round((+vol.value + d) * 20) / 20));
      vol.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  // ↑/↓ move between rows (in the panel and in Settings), wrapping around
  for (const box of [$('dock'), $('settings')]) box.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    // the selected settings tab counts as the top row; hidden tabs' controls are inert
    const rows = [...box.querySelectorAll('[role=tab][aria-selected=true], .opt .pick, .opt .switch, .opt input, #scrub, #geo-btn, #ap-help, #gallery-btn')]
      .filter(x => x.offsetParent && !x.closest('[inert]'));
    if (!rows.length || !rows.includes(document.activeElement)) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement), d = e.key === 'ArrowDown' ? 1 : -1;
    const next = rows[(i + d + rows.length) % rows.length];
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  });
}

// Grey a picker out (it shows what it would be, but can't be changed).
export function setPickerOff(key, off, why) {
  const pick = document.querySelector(`.pick[data-key="${key}"]`); if (!pick) return;
  pick.classList.toggle('off', off);
  if (off) pick.setAttribute('aria-disabled', 'true'); else pick.removeAttribute('aria-disabled');
  pick.dataset.why = off ? why : '';
}

// Grey a switch out: it shows off and can't be flipped (its saved setting is kept).
export function setSwitchOff(name, off, why) {
  const sw = document.querySelector(`.switch[data-toggle="${name}"]`); if (!sw) return;
  sw.classList.toggle('off', off);
  if (off) sw.setAttribute('aria-disabled', 'true'); else sw.removeAttribute('aria-disabled');
  if (sw.dataset.tip == null) sw.dataset.tip = sw.title || '';
  sw.title = off ? why : sw.dataset.tip;
}

export function refreshPickers(state) {
  document.querySelectorAll('.pick[data-key]').forEach(pick => {
    const key = pick.dataset.key, list = OPTIONS[key], i = list.findIndex(o => o[0] === ui[key]);
    if (i < 0) return;
    const text = pick.querySelector('.pk-text'), label = labelFor(key, list[i][0], list[i][1]);
    if (text.textContent !== label) {
      text.textContent = label;
      // slide the new value in from the side it came from
      const dir = pick.dataset.dir; delete pick.dataset.dir;
      if (dir) { text.classList.remove('from-l', 'from-r'); void text.offsetWidth; text.classList.add(+dir > 0 ? 'from-r' : 'from-l'); }
    }
    pick.setAttribute('aria-valuenow', String(i));
    pick.setAttribute('aria-valuetext', label);
    const tip = pick.dataset.why || list[i][2];
    if (tip) pick.title = tip; else pick.removeAttribute('title');
    // some lists change with the scene (each scene has its own themes): keep the pips in step
    const pips = pick.querySelector('.pk-pips');
    if (pips.children.length !== list.length) {
      pips.innerHTML = list.map((o, j) => `<i data-i="${j}"></i>`).join('');
      pick.setAttribute('aria-valuemax', String(list.length - 1));
    }
    [...pips.children].forEach((p, j) => { p.classList.toggle('on', j === i); p.title = list[j][1]; });
  });
  document.querySelectorAll('.switch[data-toggle]').forEach(sw => {
    const on = !!state[sw.dataset.toggle];
    sw.setAttribute('aria-checked', String(on));
    sw.querySelector('.sw-state').textContent = on ? 'on' : 'off';
  });
}
