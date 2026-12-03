// Game-menu style controls for the settings sheet.
//
//  - .pick[data-key]: "‹ value ›" with a row of pips under the value. Arrows (mouse) or
//    ←/→ (keyboard) step through OPTIONS[key]; clicking a pip jumps straight to it.
//  - .switch[data-toggle]: an on/off switch; click, Space/Enter or ←/→ flips it.
//  - ↑/↓ anywhere in the sheet moves between rows, like a game menu.
import { OPTIONS } from '../config/presets.js';
import { ui } from '../state/settings.js';
import { $ } from './dom.js';

const CHEV = d => `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const opts = key => OPTIONS[key].map(o => o[0]);

export function buildPickers(choose, toggle) {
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
      const vals = opts(key);
      if (i < 0 || i >= vals.length || vals[i] === ui[key]) return;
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

  const vol = $('vol');
  const paintVol = () => { vol.style.setProperty('--v', `${Math.round(vol.value * 100)}%`); $('vol-val').textContent = Math.round(vol.value * 100); };
  vol.addEventListener('input', paintVol); paintVol();
  // ←/→ in steps of 5%, not the range's 1%
  vol.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 0.05 : e.key === 'ArrowLeft' ? -0.05 : 0;
    if (!d) return;
    e.preventDefault();
    vol.value = Math.min(1, Math.max(0, Math.round((+vol.value + d) * 20) / 20));
    vol.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // ↑/↓ move between rows, wrapping around
  $('settings').addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const rows = [...$('settings').querySelectorAll('.opt .pick, .opt .switch, .opt input, #ap-help')].filter(x => x.offsetParent);
    if (!rows.length) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement), d = e.key === 'ArrowDown' ? 1 : -1;
    const next = i < 0 ? rows[d > 0 ? 0 : rows.length - 1] : rows[(i + d + rows.length) % rows.length];
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  });
}

export function refreshPickers(state) {
  document.querySelectorAll('.pick[data-key]').forEach(pick => {
    const key = pick.dataset.key, list = OPTIONS[key], i = list.findIndex(o => o[0] === ui[key]);
    if (i < 0) return;
    const text = pick.querySelector('.pk-text');
    if (text.textContent !== list[i][1]) {
      text.textContent = list[i][1];
      // slide the new value in from the side it came from
      const dir = pick.dataset.dir; delete pick.dataset.dir;
      if (dir) { text.classList.remove('from-l', 'from-r'); void text.offsetWidth; text.classList.add(+dir > 0 ? 'from-r' : 'from-l'); }
    }
    pick.setAttribute('aria-valuenow', String(i));
    pick.setAttribute('aria-valuetext', list[i][1]);
    pick.querySelectorAll('.pk-pips i').forEach((p, j) => p.classList.toggle('on', j === i));
    const [prev, next] = pick.querySelectorAll('.pk-arrow');
    prev.classList.toggle('end', i === 0);
    next.classList.toggle('end', i === list.length - 1);
  });
  document.querySelectorAll('.switch[data-toggle]').forEach(sw => {
    const on = !!state[sw.dataset.toggle];
    sw.setAttribute('aria-checked', String(on));
    sw.querySelector('.sw-state').textContent = on ? 'on' : 'off';
  });
}
