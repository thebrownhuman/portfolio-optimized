# Drive

A small 3D driving game that is also my résumé. Take the 4x4 around an island and over the
bridges of its river, knock things over, and stop on a ring to read about a job, a project or a way to reach me.

It stands on its own: nothing in the main site imports it, and the main build does not include it.

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static files in dist/, works from any path
```

Live at https://drive.shivanshmishra.in. `.github/workflows/drive-deploy.yml` tests, builds and
sends it to its own Cloudflare Pages project, `shivansh-drive`, whenever something in `drive/`
changes. The main site has its own project and workflow.

| Key | Does |
|---|---|
| WASD or arrows | drive |
| Shift, Space | boost, brake |
| Enter | open the place you are parked at |
| H, R | horn, repair the car and put it back on the road |
| J | hop: hold to crouch, let go to jump |
| P | photo mode |
| M, G, N, L | map, goals, night, sound |
| Mouse wheel, drag | zoom, look around |

On a phone there is a stick and buttons. A gamepad works too.

## Where things are

- `src/content.ts`: every fact shown in the game and in the text résumé. Edit this one first.
- `src/layout.ts`: where roads, tracks, the river, bridges, places and coffees sit.
- `src/world.ts`, `src/props.ts`: the island and the things that fall over.
- `src/bridges.ts`: the bridges: planks, beams, rails, piles and the stones they rest on.
- `src/carBody.ts`, `src/carModel.ts`: the shape of the car, and its moving parts: arms, springs, wheels, bonnet, lamps.
- `src/mapView.ts`: the map, which is the live island seen from above.
- `src/ground.ts`, `src/grass.ts`, `src/foliage.ts`, `src/flowers.ts`, `src/details.ts`: what grows and lies on the island. Close to the car the ground has real bumps, moved by noise.
- `src/tree.ts`, `src/greenery.ts`, `src/poisson.ts`: trees that branch by rule, and Poisson disk sampling, which says where they stand.
- `src/skin.ts`: what every surface is made of, and how its edges wear.
- `src/waterfall.ts`, `src/brook.ts`, `src/flow.ts`, `src/mirror.ts`: the waterfall, the pond that mirrors what stands around it, and the brook, whose ripples follow a flow map.
- `src/rays.ts`: sunbeams. Light is followed through the air and asks the shadow map at every step.
- `src/glowing.ts`: mushrooms, crystals and floating lanterns that shine at night.
- `src/softShadows.ts`: shadows that get softer the further they fall.
- `src/environment.ts`, `src/rain.ts`, `src/lamps.ts`, `src/palette.ts`: sun, sky, sea, showers, lamps and the colours for each hour. `src/moods.ts` also holds the film grade of each time of day.
- `src/snow.ts`, `src/globe.ts`: snowfall, how it settles and melts, and the snow globe that starts it. What snow looks like on things is `snowOn` in `src/shaders.ts`.
- `src/storm.ts`, `src/whirl.ts`, `src/air.ts`, `src/fire.ts`: thunder, the whirlwind, wind and sun rays, the camp fire.
- `src/life.ts`: what moves at each place and what it answers to: birds (`src/birds.ts`), the dog (`src/dog.ts`), the stamping robot, crane and open book (`src/machines.ts`), flags and washing (`src/cloth.ts`), light bulbs (`src/bulbs.ts`), start lights (`src/startLights.ts`) and the ring of fire (in `src/fire.ts`).
- `src/coast.ts`: lighthouse, wreck, treasure islet, boats and dolphins. `src/crabs.ts`: the crabs on the beach.
- `src/lap.ts`, `src/ghost.ts`: the lap timer, and your best lap driven again as a ghost.
- `src/photo.ts`: photo mode: the stopped world, the lens, the looks and the postcard.
- `src/scanner.ts`, `src/xray.ts`, `src/checkup.ts`: the body scanner: the ring and its screen, the X-ray of the car, and the findings.
- `src/headBeams.ts`: the light you see in the air ahead of the lamps.
- `src/goals.ts`: the goals and the car paints they earn.
- `src/shaders.ts`, `src/post.ts`: shared light code, and the glow, corner shade, bounced light, soft edges, film grade and grain.
- `src/carPaint.ts`, `src/sheetMetal.ts`: paint, mud and wet, and how panels dent.
- `src/quality.ts`: picks a starting level for the graphics chip and moves down when frames are slow. It also leaves frames out while the graphics chip is behind, because a queue makes the browser stall.
- `src/vehicle.ts`: driving physics (Rapier). `src/game.ts`: the loop that ties it together.
- `src/main.ts`, `src/ui.ts`: the page, menus and the text résumé, which work before the game loads.
- `src/land.ts`, `src/terrain.ts`: the land, worked out on a second thread while the game downloads.
- `vite.config.ts`: ships Rapier's WebAssembly as a binary and asks for all big files at once.
- `src/glyphs.json`: letter shapes for the 3D name, made by `npm run font`.

Built with Three.js, Rapier and Vite. Models, textures and sounds are made in code. The two
skies used for reflections come from `@pmndrs/assets` (CC0). The font is
Baloo 2 (SIL OFL) and the social icons are from Font Awesome Free (CC BY 4.0).
