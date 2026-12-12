# lakeside

A lofi ASCII room: a rope swing under an old tree over a lake, with forest and mountains
behind. Seasons, weather and time of day are selectable; music and ambience are generated
live in the browser.

The lakeside is a real 3D scene drawn by the GPU: an old tree (a branching skeleton of trunk,
roots, limbs, branches and twigs, with leaf clumps and hanging vines) on a grassy bank with
wildflowers, bushes and lupines; reeds, cattails and lily pads in the shallows, a rowboat tied
to a post, two ducks paddling by. The lake mirrors it all, with ripples, rain rings and a fish
rising now and then; the far shore, the mountains and the sky are painted. The tree fills out,
turns and goes bare with the seasons; sun rays break through the leaves; fairy lights and
fireflies come out at night. Tap anywhere to push the swing.

There's a second scene, the **rainy window**: a cosy desk under a deep window over a city, with
a ginger tabby on the sill watching the rain, a mug of tea, books, a plant, a lamp and a candle. Like the terrace it's
a real 3D room drawn by the GPU (the lamp throws a cone of light and soft shadows, a candle
warms the other side at night, the window's grey daylight or the city's glow fills the rest); the city outside stays painted. It follows the same
season, weather and time of day (frost on the glass in winter, a street tree that blossoms,
fills out, turns and goes bare, office windows lighting up at dusk). As night falls the cat glances
back at the room, reaches down from the sill and hops after, pads into the lamp light, sits and
lowers itself into a loaf to sleep on the desk; at dawn it stretches, walks back and jumps up
to the window again. Tap the lamp to switch it, the cat to make it look round, or the glass to
send a drop running down. Pick scenes from the
gallery (the scene row, or G).

The third, the **terrace**, is a real 3D model drawn by the GPU every frame: a whitewashed
Mediterranean room, its blue doors swung open onto a sunny terrace over the open sea, where a
ferry and a sailing boat cross now and then. Every cell is a ray traced into the room, so things are shaded
round and cast soft shadows, and light bounces (sun off the tiles warms the walls, the sky tints
the shade). The sun moves with the real time of day, crossing the doorway and setting into the
sea; dust drifts in its beam. At night the moon shows in its real phase, and the lamp, the fairy
lights round the arch, the ferry's windows and a lantern out on the terrace come on. Rain and
snow fall outside. The seasons change it too: bougainvillea petals and lemon blossom in spring,
full bloom in summer, fallen leaves and pomegranates in autumn, and in winter thinner flowers,
ripe lemons, oranges in the bowl and a cup of tea steaming on the table. Tap the lamp to switch it,
anywhere else for a breeze that stirs the curtain and rings the chime.

You can also turn your own photos into the scene: open the gallery (the scene row, or G), add a
photo or drop one on the page, and it's drawn as dots / ASCII. Photos are shown as they are:
season, weather, time of day, fairy lights and ambience only apply to the lakeside (music keeps
playing). Photos stay in your browser (IndexedDB) and are never uploaded. Drag to move a photo,
scroll or pinch to zoom, double-click to reset; "frame" switches between filling the screen and
showing the whole photo.

Settings (gear, or `,`) also has:

- **volume, music level, ambience level**: the sliders follow a curve, so each step sounds
  about as big as the last. The music keeps playing smoothly in a background tab.
- **reduce flashing**: lightning brightens the sky softly instead of flashing. It starts on if
  your system asks for reduced motion.
- **battery saver** (on by default): 30 frames a second once the panel has faded out, since
  the room is often left open for hours. Any input brings back the full rate.

The music follows the scene: rain softens the drums, night and rain darken the tone, thunder
dips it for a moment, and the fairy lights glow a little brighter on the beat (not with reduce
flashing on). A limiter at the end of the sound chain keeps a close thunderclap from clipping.
Taps answer with a sound (the swing's rope, the lamp's click, a knock on the glass, the cat's
purr), the pointer turns into a hand over things you can tap, and the first visit to each
scene shows a one-line tip.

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

Each scene has its own folder under `src/scenes/` with everything that belongs only to it (its
shaders, layout, moving parts, sounds and gallery thumbnail). Everything they share lives
outside: the sky, falling particles and dot / ASCII display (`render/`), the real sun, season
and weather (`world/`), and the panel (`ui/`).

Each built-in scene has its own theme music (the vibe picker lists that scene's themes) and
remembers its own season, weather, time of day, vibe and fairy lights
(`look:<scene>` in localStorage; photos share one). Style, detail, clock, flashing, battery
saver and sound are the same everywhere.

```
index.html              page markup (canvas, HUD, control panel, settings, gallery)
styles/
  base.css              theme colours, page reset, canvas
  hud.css               stats line, clock, hint, toast
  dock.css              control panel and buttons
  gallery.css           scene row, gallery sheet, drop overlay
  responsive.css        phone layout, reduced motion
src/
  main.js               boots everything and runs the frame loop
  config/presets.js     season / weather / time looks, detail sizes  <- tweak colours here
  core/                 small helpers (math, seeded random, safe localStorage)
  state/
    settings.js         what the user picked; each scene's own look (season, weather, time, vibe, lights)
    params.js           blends those picks into the live values the scenes use
    grid.js             shared grid size + baked geometry
  scenes/
    index.js            the scene list, what each scene provides, switching with a fade, resuming
    state.js            what's showing (photo, fade) for the switcher, renderer and photo scene
    lake/               the lakeside
      index.js          runs its passes (and the volume); sun / moon, the swing's pose, ducks
      world.js          the model: the tree (fixed seed), the bank, the water's edge, packed for the GPU
      swing.js          swing physics and bird flocks
      sounds.js         rain on the water, lapping, crickets, birds, the swing's creak
      music.js          its theme music: cozy, wistful, dreamy (electric piano, lazy swing)
      thumb.jpg         gallery thumbnail
      shaders/
        scene.glsl.js   the model as distance fields; a 3D texture of it for rough rays
        passes.js       VOL bakes that texture; GBUF: what each cell sees; LIGHT: each frame
                        one more sample of soft shadow and of light from the sky / bounced
        main.glsl.js    colours, the far view, the water, the swing and ducks, sun rays, weather
        frag.js         joins the pieces (and a simpler fallback without float textures)
    window/             the rainy window
      index.js          runs its three passes; what the window lets in (daylight, city, sun)
      room.js           the camera (fits any screen); the lamp, the cat, drops you tap onto the glass
      cat.js            the cat: a skeleton with jointed legs (IK), a walk with planted paws, its
                        poses, its trips sill <-> desk, and little life (gaze, ears, tail, breath)
      sounds.js         rain on the glass, drips, the city's hum, the lamp's click
      music.js          its theme music: rainy day, late night, café (felt piano, brushes, music box)
      thumb.jpg         gallery thumbnail
      shaders/
        scene.glsl.js   the room as distance fields: walls, window, desk, lamp, cat, curtains...
        passes.js       what each cell sees, and each frame one more sample of the lamp's soft
                        shadow, the window's light and bounced light into a running average
        main.glsl.js    colours, the painted city and street tree, the glass, steam
        frag.js         joins the pieces (and a simpler fallback without float textures)
    terrace/            the terrace (a 3D scene)
      index.js          runs its three passes (render/accum.js); the camera, sun / moon, taps
      sounds.js         the sea below, gulls, the wind chime, the lamp's click
      music.js          its theme music: siesta, harbour, evening
      thumb.jpg         gallery thumbnail
      shaders/
        scene.glsl.js   the room as distance fields: shapes, materials, ray marching, shadows
        passes.js       what each cell sees (once per grid size), and each frame one more
                        sample of soft shadow and bounced light into a running average
        main.glsl.js    colours, the view (sun, moon, sea, ships), curtain, dust, weather
        frag.js         joins the pieces (and a simpler fallback without float textures)
    photo/              your own photos
      index.js          draws the photo as it is
      store.js          photos in IndexedDB: import (shrink, thumbnail, accent colour)
      framing.js        fill / fit, pan and zoom, saved per photo
      gestures.js       drag / scroll / pinch / double-click on the scene to frame a photo
      thumbs.js         dot / ASCII gallery thumbnails
      shaders/frag.js   the photo pass (with "fit" margins)
  world/                shared by the scenes
    sun.js              real sun + moon position and phase, sunrise/sunset
    place.js            where to calculate for: time zone guess or (optional) your location
    season.js           auto season from the date and hemisphere, blending near the changes
    weather.js          auto weather: live conditions from Open-Meteo, cached for 30 minutes
    lightning.js        bolts, flashes and thunder in a storm
  render/
    gl.js               WebGL2 setup helpers
    atlas.js            ASCII character ramp texture
    renderer.js         render targets; the scene -> bloom -> display passes
    pass.js             what every scene's draw() uses: start the pass, shared uniforms
    accum.js            the 3D scenes' buffers: what each cell sees, and the running average of light
    smoothness.js       lowers detail if the machine can't keep up (and backs off if that doesn't help)
    shaders/
      common.glsl.js    uniforms + noise helpers
      sky.glsl.js       sky, sun, moon, stars, clouds
      effects.glsl.js   light rays + falling particles (rain, snow, leaves, petals)
      bloom.frag.js     glow blur
      display.frag.js   draws each cell as a dot or ASCII glyph
  ui/
    dock.js             control panel (scene, season, weather, time, vibe) and all option buttons
    settings-sheet.js   settings sheet with tabs (display, sound, place, help): open/close, Q/E tabs, focus, Esc
    pickers.js          game-menu controls: ‹ value › pickers, switches, ↑↓/←→ keys
    gallery.js          the gallery sheet: pick a scene; add (button, drop, paste) and delete photos
    hud.js              stats line, clock, toasts
    time-format.js      shows times in the chosen 12- or 24-hour style
    input.js            mouse, touch, keyboard, resize
    autoplay-tip.js     one-time 'how to allow autoplay' tip for the visitor's browser
    sun-panel.js        the sun card above the panel in auto time (sunrise/sunset, preview slider), Settings > place
  audio/
    index.js            the Sound API the app calls
    context.js          shared WebAudio graph + helpers
    music.js            the music engine: instruments (electric / felt piano, basses, kits, music box)
                        and grooves; plays each theme as a song (intro, A, bridge, break, A, outro;
                        1.5–2 minutes, then round again with new variations)
    ambience.js         wind, heavy-rain rumble and thunder; plays the showing scene's own sounds.js
```

### Adding a scene

Make `src/scenes/<name>/` with an `index.js` exporting the same shape as `lake/index.js`
(id, name, thumb, look, stats, themes, init, resize, step, draw, tap, space), its shaders, a
`music.js` with its themes (register them with `registerThemes`), an optional `sounds.js`
(register it with `registerSounds`), and a `thumb.jpg`; then add it to `BUILTIN` in
`src/scenes/index.js`.
