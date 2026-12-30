# Drive

My résumé as a small 3D world. Drive the car around the island, knock things over, and stop at a
sign to read about a job, a project or a way to reach me.

It is built on [folio-2025](https://github.com/brunosimon/folio-2025), the portfolio of
[Bruno Simon](https://bruno-simon.com), who shares it under the MIT license. The game itself is
Bruno's work: driving, camera, weather, sounds, lab, altar and so on. The island is my own. See
[Credits](#credits).

It stands on its own: nothing in the main site imports it, and the main build does not include it.

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static files in dist/, works from any path
```

Live at https://drive.shivanshmishra.in. `.github/workflows/drive-deploy.yml` tests, builds and
sends it to its own Cloudflare Pages project, `shivansh-drive`, whenever something in `drive/`
changes on `main`. The main site has its own project and workflow.

## Controls

| Input | Does |
|---|---|
| WASD or arrows | drive |
| Shift | boost |
| Ctrl left or B | brake |
| C or X (LB on a gamepad) | drift: hold it while turning, let go to straighten |
| N or Q (RB on a gamepad) | nitro. Drifting fills the tank |
| G | garage: choose a car. T there: tune it, R: back to what the factory made |
| Space | jump |
| Enter | interact |
| R, H, M, L | respawn, horn, map, sound |
| Num keys or num pad | hydraulics |
| V (right stick on a gamepad) | view: from above, behind the car, over the bonnet |
| Left drag | turn the camera. The angle stays, also after a reload |
| Right drag | move the camera |
| Mouse wheel | zoom |

The weather and the time of day can be picked in the options menu. Headlights come on by themselves
at dusk, at night and in rain.

## The island

A bay with towers, a palm shaped island, an old town of clay, dunes and two snowy mountains, on
256 × 256 metres. Land and buildings are made by code while the game loads, in a worker. Only some
trees and small objects are model files from folio-2025.

| File in `sources/Game/Land/` | Holds |
|---|---|
| `layout.js` | **The map**: curves of the roads, water, mountains, places and spots to start from |
| `build.js`, `curves.js`, `places.js` | heights, distance to roads, ground kinds, where plants may grow |
| `content.js`, `stunts.js` | where each sign, object and jump stands |
| `town.js`, `sites/`, `kit.js` | buildings, bridges, boats, lamps, tyre walls |
| `ground.js`, `water.js`, `solid.js`, `Nature.js`, `pictures.js` | how ground, water and buildings look |
| `chart.js` | the drawn map of the entry and the map window |

`sources/Game/World/` shows it: `Floor`, `Grass`, `Plants`, `Town`, `WaterSurface`, `Mirror`,
`Waterfall`, `SunRays`, `Snow` and the signs in `Places/`. `Intro.js` and `Chart.js` are the entry.

`npm test` checks that no start point, sign or jump ends up in the water, and that the car has room
where it starts. Run it after moving something in `layout.js`.

### Places to drive for fun

| Place | What happens there |
|---|---|
| Test strip, north of the river | Stand in the box and go: time, 0 to 100 and speed over a short straight |
| Drift park, next to it | As many drift points as possible in 30 seconds, with a medal for good ones |
| Altar, at the foot of the snow mountain | It takes every car that drives in. A counter shows the cars of all visitors, and every 20th wakes the tornado |
| Endless drive, a sign near the start | Arrows lead from one place of the résumé to the next. Gates add time |

`sources/Game/Runs/` holds the rules, without any graphics, and the panel at the top. `RoadGraph.js`
and `Route.js` find the way over the roads. `World/Places/ProvingGround.js` and `EndlessRoads.js` show
it. The best runs are kept in the browser. After changing the map, take new pictures of it for
`static/ui/map/`.

## The cars

Five cars stand in the garage next to downtown. Each has its own body, weight, engine, grip, drift,
nitro and engine sound. The choice is kept for the next visit.

| Car | Is |
|---|---|
| Root Access (`safar`) | the off-roader of folio-2025, in blue, with a snorkel (`bodies/safar.js`): it can stay in the sea |
| Overclock (`bijli`) | a hypercar |
| Full Stack (`sherni`) | a super SUV |
| Monolith (`haathi`) | a monster truck: its engine is higher than the sea is deep, so it can stay in the sea as well |
| Hotfix (`raftaar`) | a racer |

- `sources/data/cars.js`: **everything that makes a car drive the way it does.** Add a car here.
- `sources/Game/Cars/bodies/`: their shapes, made by code with `carKit.js`. They use the paint and
  the palette of the first car. Names and shapes are my own, no brand is meant.
- `sources/Game/Cars/Cars.js`: swaps the car. A body is made the first time somebody comes near it.
- `sources/Game/Cars/effects/`: nitro flames, headlights, skid marks, smoke, dust, clods and drops.
  `utilities/thrown.js` says what a tyre throws up on which ground.
- `sources/Game/Physics/wading.js`: cars in water. `intake` in `data/cars.js` is where the engine of
  a car is, or the end of its snorkel. With water above that place the engine fails after a few
  seconds, and the car goes down with that end first. `floats` says whether it swims before that.
- `sources/Game/Materials/getWadingMaterial.js`: how the part of a car below the surface looks.
- `sources/Game/World/Places/Garage.js`, `Cars/CarPicker.js`: the garage and its panel.
- `sources/Game/Cars/tuning.js`: what the player can set for each car (height, springs, grip, power),
  how far, and what that changes. `Cars/CarTuner.js` is the panel with the sliders. The settings are
  kept in the browser. `Cars.js` has the car of the factory as `current` and the one with the
  settings as `tuned`: anything that drives has to take the second one.
- `sources/Game/Physics/`: `drift.js`, `nitro.js` and `DriftScore.js`.

`npm test` checks that every car is complete, slides by itself and comes back when the button is let go.
It also drives every car with every setting at its end, which must neither shake nor fall over.

## Other changes made to folio-2025

- `sources/data/`: my jobs, projects, links and lab. **Edit these files to change the résumé.** The
  other texts are in `sources/index.html`.
- `sources/data/glyphs.json`: letter shapes for the 3D name on the ground.
- `sources/Game/Physics/PhysicsVehicle.js`: takes its numbers from the chosen car.
- `sources/Game/Hud.js`: speed, nitro tank and drift points.
- `sources/Game/utilities/viewAngle.js`, `View.js`: the camera angle that can be turned and stays.
- `sources/Game/DriveView.js`, `utilities/seats.js`, `Land/sky.js`: driving with the road ahead in view.
- `sources/Game/Quality.js`, `utilities/performance.js`: finds the sharpest picture that stays smooth.
- `sources/data/climate.js`, `sources/Game/utilities/climate.js`, `Weather.js`, `Cycles/Cycles.js`,
  `Options.js`: picking the weather and the time of day.
- `sources/Game/Atmosphere.js`: cloud shadows, wet ground, puddles, rain rings, lightning flashes.
- `sources/Game/Passes/grade.js`: film grade for each time of day.
- `sources/Game/Passes/cheapDOF.js`: the blur skips every pixel that is in focus.
- `sources/Game/World/CarDirt.js`: mud on the car, washed off by water.

Whispers, cookies, the altar and the leaderboard are shared by all visitors through the small game server in
[server](server). The game runs without it too. `VITE_SERVER_URL` says where it is, empty switches it off.

## While developing

`vite.config.js` holds the settings. `window.game` is available with `npm run dev` only. Add these
to the address: `#debug` for the debug panel, `#stats` for frame times, `#skip` to skip the intro once.

`VITE_DAY_CYCLE_PROGRESS`, `VITE_YEAR_CYCLE_PROGRESS` and `VITE_PLAYER_SPAWN` fix the time of day,
the season and the place where the car starts.

## Credits

- Game, car, small models, textures and code: [folio-2025](https://github.com/brunosimon/folio-2025), MIT,
  © 2025 Bruno Simon. The license is in `license.md` and is sent along with the site.
- Music: Kounine, CC0.
- Nitro and tyre sounds: made by code for this game.
- Fonts: Amatic SC, Nunito, Reem Kufi and Baloo 2 (SIL OFL), Pally (Fontshare).
- Skill icons: Simple Icons, CC0.
- Made with Three.js, Rapier, GSAP, Howler.js and Vite.
