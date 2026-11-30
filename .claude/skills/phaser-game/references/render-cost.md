# Render cost in Phaser 4: measuring it and baking static drawings

Read this when a scene feels heavy (fans, battery, a hot GPU) for what it shows, or before you add
decoration drawn with `Graphics`. The case that produced it: Square Up's background shapes and
sprinkle cards were Graphics, about 20k commands, and solo play sent 80k vertices and 1 MB of
geometry to the GPU every frame, at the display's refresh rate. Painting them once per layout took
that to 1.6k vertices and 25 KB, and main-thread time per frame from 34% busy to 8%.

## Why Graphics costs every frame

A `Graphics` object stores drawing commands, not pixels. In WebGL Phaser turns every visible
Graphics back into triangles on every frame it renders, then uploads them. Moving, rotating or
scaling it doesn't add cost, and holding it still doesn't save any: a motionless 10k-command dot
pattern costs the same each frame as an animated one. Phaser renders every frame whether or not
anything changed, and doesn't cap the frame rate, so a 120 Hz display does all this 120 times a
second.

What stays cheap: Images, Sprites and TileSprites from textures (a quad each), Text whose content
doesn't change, and Graphics that are small (a few dozen commands) or hidden (`setVisible(false)`
skips them).

## The rule

A drawing that changes less often than every frame doesn't stay a live Graphics. Bake it:

- Static backgrounds and decoration that sit together: paint all of them onto one canvas texture
  per layout and show that as one Image. See `games/square-up/src/engine/view/kit-view.ts`.
- A single static card or panel: bake it into its own canvas texture and show it as an Image. See
  `bakeSprinklePanel` in `games/square-up/src/engine/view/kit-shapes.ts`.
- Repeated pieces (cells, particles, confetti): one generated texture per look, many Images. See
  `games/square-up/src/engine/view/textures.ts`.
- Something that moves as a whole (drifts, spins, scales): bake it, then move the Image. Redraw
  the texture only when its look changes.
- Graphics stay right for drawings that really change shape every frame, and for short-lived
  effects that are hidden the rest of the time.

Ask whether decorative motion is worth anything before keeping it. In Square Up nobody noticed
the background drifting, so it was dropped, which let the whole background become one image.

## How to bake in 4.2.1

`Graphics#generateTexture(target, width, height)` draws through Phaser's Canvas 2D renderer,
using the Graphics object's own position, rotation and scale. Pass a canvas texture's canvas to
paint several drawings onto one texture in turn; it doesn't clear between calls.

```ts
const texture = scene.textures.createCanvas(key, width, height); // null if the key is taken
const brush = scene.make.graphics({}, false);                    // false: not on the display list
for (const shape of shapes) {
  brush.setPosition(shape.x, shape.y).setRotation(shape.turn).setScale(shape.scale);
  shape.draw(brush);                                             // helpers call brush.clear() first
  brush.generateTexture(texture.getCanvas(), width, height);
}
brush.destroy();
texture.refresh();                                               // upload once, after painting
scene.add.image(0, 0, texture).setOrigin(0).setDepth(depth);
```

Traps hit while getting there:

- Don't set `setScrollFactor(0)` on the brush. `generateTexture` subtracts camera scroll times
  scroll factor, and a factor of 0 doubled the offset.
- Negative coordinates fall off the canvas. Most draw helpers centre the shape on the Graphics
  origin, so position the brush so the whole shape lands inside the texture, with a pixel or two
  of margin for antialiasing.
- Bake at the scale the drawing is shown (device pixels), or the Image will be blurry.
- Paint and `refresh()` the texture before creating the Image that shows it.
- Baking many overlapping shapes into separate textures, through either `DynamicTexture.draw` or
  `generateTexture`, showed irregular missing chunks on screen, though each texture was whole on
  its own. The cause wasn't found. One canvas for a layer of static shapes avoids it; check a
  `see` capture whenever you bake.
- Remove each texture you create (`scene.textures.remove(texture)`) when the layout is redrawn or
  the view is destroyed, and give keys a serial number so re-layouts don't collide.
- Canvas antialiasing differs slightly from WebGL's, so a pixel diff against the old capture shows
  edge noise even when the bake is right.
- Depth ties between objects resolve by creation order. An Image created in `layout()` lands above
  same-depth objects created earlier, so give it its own depth.

## Measuring it

Count what reaches the GPU per frame by wrapping the WebGL calls. These counts don't depend on the
machine, so before and after numbers compare cleanly; headless fps does, so ignore it. Run it in headless Chromium against the dev
server: the desktop app's browser pane pauses `requestAnimationFrame` while the pane is hidden. Use
a debug stage (`?stage=<name>&debug=1`; without `debug=1` the stage is ignored outside test mode).
Save as `games/<slug>/.measure.mjs` so it resolves `@playwright/test`, and delete it afterwards.

```js
import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await page.goto(process.argv[2]);
await page.waitForTimeout(2500);
console.log(await page.evaluate(async () => {
  const gl = document.querySelector('canvas').getContext('webgl'); // Phaser 4.2 uses WebGL 1
  const P = Object.getPrototypeOf(gl);
  let draws = 0, verts = 0, bytes = 0, frames = 0, run = true;
  const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f(a); return o.apply(this, a); }; return () => { P[n] = o; }; };
  const undo = [
    wrap('drawElements', (a) => { draws++; verts += a[1]; }),
    wrap('drawArrays', (a) => { draws++; verts += a[2]; }),
    wrap('bufferData', (a) => { bytes += a[1]?.byteLength ?? 0; }),
    wrap('bufferSubData', (a) => { bytes += a[2]?.byteLength ?? 0; }),
  ];
  const loop = () => { frames++; if (run) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  await new Promise((r) => setTimeout(r, 3000));
  run = false; undo.forEach((f) => f());
  return { fps: frames / 3, drawsPerFrame: draws / frames, vertsPerFrame: Math.round(verts / frames), uploadKBPerFrame: +(bytes / frames / 1024).toFixed(1) };
}));
await browser.close();
```

Rough budgets for a 2D game at rest: a few thousand vertices and tens of KB uploaded per frame.
Tens of thousands of vertices, or hundreds of KB, mean something is being rebuilt every frame.
To find it, count the commands in each visible Graphics (`graphics.commandBuffer.length`) in the
scene's display list, or hide a group of objects and measure again.
