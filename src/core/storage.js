// localStorage wrapper that never throws (private mode, blocked storage).
export const store = {
  get(k, d) { try { const v = localStorage.getItem('lakeside:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('lakeside:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
