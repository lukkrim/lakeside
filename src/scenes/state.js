// What's showing right now, shared by the scene switcher, the renderer and the photo scene:
// the decoded photo (if a photo is showing), its record, and how faded-in the picture is.
export const scene = { img: null, rec: null, version: 0, fade: 1, fadeTo: 1 };

const listeners = [];
// cb(what): 'scene' when a different scene is showing, 'frame' when a photo's framing changed
export const onScene = cb => listeners.push(cb);
export const changed = (what = 'scene') => listeners.forEach(cb => cb(what));
