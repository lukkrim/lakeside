# lakeside

A lofi ASCII room: a rope swing under an old tree over a lake, with forest and mountains
behind. Seasons, weather and time of day are selectable; music and ambience are generated
live in the browser.

You can also turn your own photos into the scene: open the gallery (the scene row, or G), add a
photo or drop one on the page, and it's drawn as dots / ASCII. Photos are shown as they are:
season, weather, time of day, fairy lights and ambience only apply to the lakeside (music keeps
playing). Photos stay in your browser (IndexedDB) and are never uploaded. Drag to move a photo,
scroll or pinch to zoom, double-click to reset; "frame" switches between filling the screen and
showing the whole photo.

Live: https://lukkrim.github.io/lakeside/

## Run it

It uses ES modules, so open it through a local server rather than double-clicking the file:

```bash
python3 lakeside/tools/serve.py
```

Then visit http://localhost:5181. This small server tells the browser not to cache, so a reload
always picks up your latest edits (plain `python3 -m http.server` lets Chrome keep old CSS/JS).

## Deploying

The site is served by GitHub Pages from `main`. Every CSS and JS file is loaded as
`file?v=<hash>`, so after a push each changed file is fetched fresh and unchanged files stay
cached, and visitors never get a mix of old and new code. `tools/stamp.py` writes those
versions into `index.html` (an import map for the modules); a pre-commit hook runs it for you.
Install the hook once per clone:

```bash
sh tools/install-hooks.sh
```

## Where things live

```
index.html              page markup (canvas, HUD, control panel, settings, gallery)
assets/lake.jpg         the lakeside's gallery thumbnail (a summer-day capture of the scene)
styles/
  base.css              theme colours, page reset, canvas
  hud.css               stats line, clock, hint, toast
  dock.css              control panel and buttons
  gallery.css           scene row, gallery sheet, drop overlay
  responsive.css        phone layout, reduced motion
src/
  main.js               boots everything, runs the frame loop, keeps it smooth
  config/presets.js     season / weather / time looks, detail sizes  <- tweak colours here
  core/                 small helpers (math, seeded random, safe localStorage)
  state/
    settings.js         what the user picked in the panel
    params.js           blends those picks into the live values the scene uses
    grid.js             shared grid size + baked geometry
  world/
    bake.js             builds the tree, limbs, vines, swing anchors, fairy lights
    dynamics.js         swing physics, birds, lightning
    sun.js              real sun + moon position and phase, sunrise/sunset
    place.js            where to calculate for: time zone guess or (optional) your location
    season.js           auto season from the date and hemisphere, blending near the changes
    weather.js          auto weather: live conditions from Open-Meteo, cached for 30 minutes
  photo/
    store.js            the visitor's photos in IndexedDB: import (shrink, thumbnail, accent colour)
    scene.js            lake or photo: switching with a fade, resuming, per-photo framing
    thumbs.js           draws gallery thumbnails as dots / ASCII
  render/
    gl.js               WebGL2 setup helpers
    atlas.js            ASCII character ramp texture
    renderer.js         render targets and the scene -> bloom -> display passes
    shaders/
      common.glsl.js    uniforms + noise helpers
      scenery.glsl.js   sky, clouds, moon, mountains, far forest
      water.glsl.js     lake, reflections, glints, ripples
      tree.glsl.js      trunk, canopy, hanging vines
      swing.glsl.js     ropes, plank, knots
      shore.glsl.js     grassy bank by the roots
      shadows.glsl.js   shadows that follow the sun (canopy, trunk, swing seat)
      effects.glsl.js   light rays + falling particles
      scene-main.glsl.js  puts the layers together
      scene.frag.js     joins the pieces above into one shader
      bloom.frag.js     glow blur
      photo.frag.js     a visitor's photo, shown as it is (with "fit" margins)
      display.frag.js   draws each cell as a dot or ASCII glyph
  ui/
    dock.js             control panel (season, weather, time, vibe) and all option buttons
    settings-sheet.js   settings sheet with tabs (display, sound, place, help): open/close, Q/E tabs, focus, Esc
    pickers.js          game-menu controls in settings: ‹ value › pickers, switches, ↑↓/←→ keys
    hud.js              stats line, clock, toasts
    time-format.js      shows times in the chosen 12- or 24-hour style
    input.js            mouse, touch, keyboard, resize
    autoplay-tip.js     one-time 'how to allow autoplay' tip for the visitor's browser
    sun-panel.js        sun row in auto time (sunrise/sunset, preview slider) and Settings > place
    gallery.js          the gallery sheet: pick, add (button, drop, paste) and delete photos
    framing.js          drag / scroll / pinch to frame a photo
  audio/
    index.js            the Sound API the app calls
    context.js          shared WebAudio graph + helpers
    music.js            lofi chords, bass, drums, lead; the three vibes (VIBES) live here
    ambience.js         rain, wind, water, crickets, birds, thunder, creak
```
