# Drive: a playable résumé

A 3D driving game that is also Shivansh Mishra's résumé. Same genre as Bruno Simon's
portfolio (drive a small vehicle, knock things over, stop at places to read them), with its
own world, models and code.

## Rules
- Lives only in `drive/`. No file of the existing site changes, and the root build does not
  include this folder.
- Every fact comes from the live site (`public/llms.txt`, Career, About, projects.json).
  Nothing invented. All of it sits in `src/content.ts`.
- No downloaded 3D models or sounds: everything is built in code. Font: Baloo 2
  (SIL OFL). Social icon shapes: Font Awesome Free brands (CC BY 4.0).

## World
An island at golden hour with roads, dunes and logs. A river splits it into a north and a south
half, a creek cuts off the north-west corner, and bridges, a lake with an islet and a shallow ford
lead across. Dirt tracks go round the outside and up to a lookout. The vehicle is a small, chunky
off-road 4x4 with a roll cage, an open bed and suspension arms that move (the first idea, an
auto-rickshaw, was dropped).

| Place | Where | What |
|---|---|---|
| Name plaza | centre | SHIVANSH MISHRA in 3D letters you can knock over |
| Career | west road, 3 arches in date order | HighRadius, GE HealthCare intern, GE HealthCare |
| Projects | north road, 5 billboards | the 5 projects, link to each page |
| About / Education | inside the ring, west | camp with a notice board, graduation cap |
| Skills | inside the ring, east | crates to smash |
| Bug bowling, stunt ramp, dunes, lap timer | east and off the road | play |
| Contact | south shore | email, GitHub, LinkedIn, X, Instagram |

Ten coffees are hidden around the island.

West of the centre a waterfall fills a pond that mirrors its surroundings, and a brook runs from it.
By day sunbeams fall between the trees; at night mushrooms, crystals and floating lanterns shine.

## Controls
WASD / arrows, Shift boost, Space brake, H horn, R back on road, Enter open, M map,
N night, wheel zoom, drag look. Touch: joystick and buttons. Gamepad works too.

## Must hold
- Résumé is readable without playing (button on the start screen and in the HUD).
- Keyboard can reach every menu; reduced motion is respected.
- The page and the text résumé load first; the 3D part follows on its own.
- Runs on an Intel iGPU: merged static geometry, one shadow map, resolution and effects drop by themselves.
- About 100 frames a second with everything on, on a laptop RTX 4060 at 2477 x 1455, and no stalls.

## Done when
- Unit tests pass: vehicle drives, steers the right way, brakes, reverses, does not roll at
  top speed; lap timer; layout (no pad blocked, no collectible in the sea).
- Production build passes, and every place has been visited in a real browser.
