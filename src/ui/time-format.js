// Formats a time for display in the visitor's chosen clock style (12- or 24-hour).
import { ui } from '../state/settings.js';

export const fmtTime = d => (d
  ? d.toLocaleTimeString([], ui.clock === '24h' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' })
  : '—');
