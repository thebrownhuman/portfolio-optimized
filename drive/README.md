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
| C or X (LB or RB on a gamepad) | drift: hold it while turning |
| Space | jump |
| Enter | interact |
| R, H, M, L | respawn, horn, map, sound |
| Num keys or num pad | hydraulics |
| Left drag | turn the camera. The angle stays, also after a reload |
| Right drag | move the camera |
| Mouse wheel | zoom |

The weather and the time of day can be picked in the options menu.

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

## Other changes made to folio-2025

- `sources/data/`: my jobs, projects, links and lab. **Edit these files to change the résumé.** The
  other texts are in `sources/index.html`.
- `sources/data/glyphs.json`: letter shapes for the 3D name on the ground.
- `sources/Game/Physics/drift.js`, `PhysicsVehicle.js`: the drift.
- `sources/Game/utilities/viewAngle.js`, `View.js`: the camera angle that can be turned and stays.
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
to the address: `#debug` for the debug panel, `#stats` for frame times, `#skip` to skip the intro.

`VITE_DAY_CYCLE_PROGRESS`, `VITE_YEAR_CYCLE_PROGRESS` and `VITE_PLAYER_SPAWN` fix the time of day,
the season and the place where the car starts.

## Credits

- Game, car, small models, textures and code: [folio-2025](https://github.com/brunosimon/folio-2025), MIT,
  © 2025 Bruno Simon. The license is in `license.md` and is sent along with the site.
- Music: Kounine, CC0.
- Fonts: Amatic SC, Nunito, Reem Kufi and Baloo 2 (SIL OFL), Pally (Fontshare).
- Skill icons: Simple Icons, CC0.
- Made with Three.js, Rapier, GSAP, Howler.js and Vite.
