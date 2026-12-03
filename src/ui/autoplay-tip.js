// One-time tip that explains how to let this site autoplay music next time.
//
// Websites can't ask for autoplay permission: there is no browser API or prompt for it.
// It's the visitor's own browser setting (Safari, Firefox, Edge) or something the browser learns
// over time (Chrome). So when autoplay was blocked on load, we show the right steps for the
// browser in use, once, right after the first click starts the music. A link in Settings reopens it.
import { store } from '../core/storage.js';
import { Sound } from '../audio/index.js';
import { $ } from './dom.js';
import { closeSettings } from './settings-sheet.js';

function detectBrowser() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Android/.test(ua)) return 'android';
  if (/Chrome\/|CriOS\//.test(ua)) return 'chrome';
  if (/Safari\//.test(ua)) return 'safari';
  return 'other';
}

const host = () => location.host || 'this site';
const STEPS = {
  safari: () => `In the menu bar choose <b>Safari → Settings for ${host()}…</b>, then set <b>Auto-Play</b> to <b>Allow All Auto-Play</b>.`,
  firefox: () => `Click the <b>permissions icon</b> at the left of the address bar, find <b>Autoplay</b>, and choose <b>Allow Audio and Video</b>.`,
  edge: () => `Open <b>Settings → Cookies and site permissions → Media autoplay</b> and add <b>${host()}</b> under <b>Allow</b>.`,
  chrome: () => `Chrome has no switch for this. It learns from you: after you've played music here a few times, it will start on its own.`,
  android: () => `Chrome on Android learns from you: after a few visits where you play music, it will start on its own.`,
  ios: () => `iPhone and iPad always need one tap to start sound. There's no setting to change it.`,
  other: () => `Look in your browser's site settings for <b>autoplay</b> or <b>sound</b> and set it to <b>Allow</b> for ${host()}.`,
};

let blockedOnLoad = false;

export function showAutoplayTip() {
  $('ap-body').innerHTML = STEPS[detectBrowser()]();
  $('autoplay-tip').hidden = false;
  requestAnimationFrame(() => $('autoplay-tip').classList.add('show'));
}
function hideTip() {
  $('autoplay-tip').classList.remove('show');
  setTimeout(() => { $('autoplay-tip').hidden = true; }, 350);
}

// Call right after the first Sound.start() on page load.
export function initAutoplayTip() {
  $('ap-ok').addEventListener('click', hideTip);
  $('ap-help').addEventListener('click', () => { closeSettings(); showAutoplayTip(); });
  // Give the browser a moment to decide; if sound still isn't running, autoplay was blocked.
  setTimeout(() => { blockedOnLoad = (Sound.state.music || Sound.state.amb) && !Sound.running; }, 600);
  Sound.onChange(running => {
    if (running && blockedOnLoad && !store.get('autoplayTipSeen', false)) {
      store.set('autoplayTipSeen', true);
      setTimeout(showAutoplayTip, 900); // let the music start first
    }
  });
}
