// The game itself: puts physics, world, camera, sound and controls together and runs the loop
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Sounds } from "./audio";
import { CameraRig } from "./cameraRig";
import { CarModel, silhouette } from "./carModel";
import { checkup } from "./checkup";
import { links, projectUrl, projects } from "./content";
import { Environment } from "./environment";
import { FOOT } from "./flow";
import { Grass } from "./grass";
import { Ground } from "./ground";
import { Input, type Action } from "./input";
import { GhostCar, LapTape } from "./ghost";
import { land } from "./land";
import { LapTimer } from "./lap";
import { Goals, PAINTS, READABLE, type GoalId } from "./goals";
import { CHECKPOINTS, CHEST, COFFEES, DUNES, FIRE, GLOBE, LIGHTHOUSE, SCANNER, SEA_LEVEL, SPAWN, deckHeight, floorHeight, freshWater, groundHeight, inlandWater, nearestRoad, onHard, outerCoast, places, type Place } from "./layout";
import { MapView } from "./mapView";
import { Particles } from "./particles";
import { PhotoMode } from "./photo";
import { Post } from "./post";
import { Backlog, LEVELS, Pace, startLevel } from "./quality";
import { Rain } from "./rain";
import { Snow } from "./snow";
import { softenShadows } from "./softShadows";
import { Props, type Prop } from "./props";
import { loadReflection } from "./reflection";
import { shared, shareLand } from "./shaders";
import { Storm } from "./storm";
import { Tracks } from "./tracks";
import type { PlaceAction, UI } from "./ui";
import { GRAVITY, NO_INPUT, RIDE_HEIGHT, Vehicle } from "./vehicle";
import { Whirl } from "./whirl";
import { XRay } from "./xray";
import { World } from "./world";

const STEP = 1 / 60;
const PAD_RADIUS = 3.6;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const store = {
  get: (key: string) => { try { return localStorage.getItem(`drive:${key}`); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(`drive:${key}`, value); } catch { /* private mode */ } },
};

export async function startGame(ui: UI) {
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const savedLap = Number(store.get("lap")) || null;
  const lap = new LapTimer(CHECKPOINTS, 6.5, savedLap);
  const tape = new LapTape(store.get("ghost"));
  const goals = new Goals(store.get("goals"));
  let paint = PAINTS.find((p) => p.id === store.get("paint") && goals.owns(p)) ?? PAINTS[0];
  const sounds = new Sounds(store.get("muted") === "1");
  const carPosition = new THREE.Vector3(SPAWN.x, RIDE_HEIGHT, SPAWN.z);

  ui.hooks = {
    travel: (p) => travel(p.x, p.z, p.heading),
    actionFor,
    bestLap: () => lap.best,
    paint: (p) => {
      paint = p;
      store.set("paint", p.id);
      car.paint.spray(p.hex, p.metal);
      ui.goals(goals, paint);
    },
    dialog: (open) => {
      input.enabled = playing && !open;
      map.toggle(open === "map");
      input.held.clear();
      input.aim = null;
    },
  };
  ui.pressed("sound", !sounds.muted);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  // Signs are drawn on canvases, so the font must be there first
  const coming = Promise.all([loadReflection(renderer, "sunset"), RAPIER.init(), ...[600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Baloo 2"`))]);

  // What needs none of that is made while it is on its way
  const grass = new Grass(ui.touch ? 40_000 : 190_000);
  const rain = new Rain(6500, 1600);
  const snow = new Snow(9000);
  const storm = new Storm(sounds, calm);
  const whirl = new Whirl();
  const ghost = new GhostCar(silhouette());
  const [daySky] = await coming;

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  softenShadows(renderer);
  renderer.info.autoReset = false;
  const gl = renderer.getContext();
  const chip = gl.getExtension("WEBGL_debug_renderer_info");
  const pace = new Pace(startLevel(chip ? String(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL)) : "", ui.touch));

  const scene = new THREE.Scene();
  const physics = new RAPIER.World(GRAVITY);
  physics.timestep = STEP;
  const events = new RAPIER.EventQueue(true);
  const environment = new Environment(scene, LEVELS[pace.level].shadow);
  environment.setReflection("day", daySky);
  const world = new World(physics, 90);
  const tracks = new Tracks(renderer, ui.touch ? 1024 : 2048);
  scene.add(world.group, grass.mesh, rain.group, snow.mesh, storm.mesh, whirl.group, ghost.group);
  const vehicle = new Vehicle(physics, SPAWN.x, SPAWN.z, SPAWN.heading);
  const car = new CarModel();
  car.paint.spray(paint.hex, paint.metal);
  scene.add(car.group);
  const particles = new Particles(scene, calm);
  const xray = new XRay(renderer, car);
  world.scanner.connect(xray.target.texture);
  const rig = new CameraRig(canvas, calm);
  const map = new MapView(ui.map, calm);
  const post = new Post(renderer, 4, environment.sun);
  const photo = new PhotoMode({
    hour: (hour) => environment.setHour(hour),
    shoot,
    taken: () => {
      sounds.shutter();
      note("photo");
    },
    closed: () => {
      input.enabled = !ui.dialogOpen;
      before = performance.now();
    },
  });

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    rig.resize(innerWidth / innerHeight);
  };
  addEventListener("resize", resize);

  /** Draws as much as this machine can keep up with */
  function applyLevel() {
    const { ratio, share, shadow, penumbra, shade, rays } = LEVELS[pace.level];
    renderer.setPixelRatio(Math.min(devicePixelRatio, ratio));
    environment.setShadows(shadow, penumbra);
    grass.setShare(share);
    rain.setShare(share);
    snow.setShare(share);
    post.shade = shade;
    post.rays = rays;
    world.shafts.visible = !rays;
    resize();
  }
  applyLevel();

  // ---- game state

  let playing = false;
  let active: Place | null = null;
  /** Coffees stay found between visits, until all ten were */
  const keepCoffees = !goals.reached("coffee");
  let found = 0;
  let struck = false;
  let sunk = 0;
  let tipped = 0;
  let airborne = 0;
  let last = { x: SPAWN.x, z: SPAWN.z };
  const prevP = new THREE.Vector3().copy(vehicle.body.translation());
  const prevQ = new THREE.Quaternion().copy(vehicle.body.rotation());
  const prevV = new THREE.Vector3();

  const input = new Input(act);
  ui.bindTouch(input, { horn: () => act("horn"), reset: () => act("respawn") }, () => 0.2);
  world.coffees.forEach((c, i) => {
    if (!keepCoffees || !goals.has("coffee", String(i))) return;
    c.taken = true;
    c.mesh.visible = false;
    found++;
  });
  ui.coffees(found, COFFEES.length);
  ui.goals(goals, paint);

  /** Something happened that may count towards a goal */
  function note(id: GoalId, item?: string) {
    if (!playing || goals.reached(id)) return;
    const goal = goals.note(id, item);
    store.set("goals", goals.save());
    ui.goals(goals, paint);
    if (!goal) return;
    ui.reached(goal, PAINTS.find((p) => p.goals === goals.count));
    sounds.win();
    particles.confetti(carPosition.x, carPosition.y + 1.6, carPosition.z, 60);
  }

  /** Puts every bolt back. Returns false when nothing was broken */
  function repair() {
    world.props.remove("debris");
    for (const mesh of debris.splice(0)) scene.remove(mesh);
    car.paint.wash();
    return car.repair();
  }

  function travel(x: number, z: number, heading: number, fix = true) {
    if (fix) repair();
    vehicle.place(x, z, heading, floorHeight(x, z) + RIDE_HEIGHT + 0.25);
    prevP.copy(vehicle.body.translation());
    prevQ.copy(vehicle.body.rotation());
    prevV.set(0, 0, 0);
    carPosition.copy(prevP);
    rig.snap(carPosition);
    sunk = tipped = 0;
    lap.cancel();
    ui.lap(null);
  }

  function respawn() {
    const spot = nearestRoad(last.x, last.z);
    travel(spot.x, spot.z, spot.heading);
  }

  function actionFor(p: Place): PlaceAction | null {
    switch (p.kind) {
      case "project":
        return { label: "Open project page", href: projectUrl(projects[p.index]) };
      case "contact": {
        const link = links[p.index];
        return { label: link.id === "email" ? "Write an email" : `Open ${link.label}`, href: link.url };
      }
      case "about":
        return { label: "Read the full résumé", run: () => ui.open("resume") };
      case "skills":
        return { label: "Stack them again", run: () => world.props.reset("crates") };
      case "bowling":
        return { label: "Set up the pins", run: resetBowling };
      default:
        return null;
    }
  }

  function resetBowling() {
    world.props.reset("bowling");
    world.props.reset("bowling-pins");
    struck = false;
  }

  function act(action: Action) {
    if (action === "enter") ui.runAction();
    else if (action === "horn") {
      sounds.horn();
      world.life.honk();
    }
    else if (action === "respawn") {
      const broken = car.damage > 0.1;
      respawn();
      if (broken) ui.toast("Good as new");
    }
    else if (action === "map" || action === "goals") ui.open(action);
    else if (action === "photo") {
      if (!playing || ui.dialogOpen) return;
      input.enabled = false;
      input.held.clear();
      input.aim = null;
      sounds.drive(0, 0, 0, false);
      sounds.scrape(0);
      photo.start(carPosition, vehicle.heading(), environment.hour);
    }
    else if (action === "night") environment.toggle();
    else {
      sounds.setMuted(!sounds.muted);
      store.set("muted", sounds.muted ? "1" : "0");
      ui.pressed("sound", !sounds.muted);
    }
  }
  environment.onNight = (night) => ui.pressed("night", night);
  ui.onClick("night", () => act("night"));
  ui.onClick("sound", () => act("sound"));
  ui.onClick("snap", () => act("photo"));

  // ---- crashes

  const debris: THREE.Object3D[] = [];
  const push = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const local = new THREE.Vector3();
  const localPush = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  let sinceCrash = 1;
  /** Seconds of slow motion left after a hard crash */
  let halt = 0;
  let sinceDrag = 0;
  let warned = false;
  type Touches = ReturnType<Vehicle["touches"]>;

  /** From the world into the car's own space */
  function inside(point: THREE.Vector3) {
    turn.copy(vehicle.body.rotation()).invert();
    return local.copy(point).sub(vehicle.body.translation() as THREE.Vector3).applyQuaternion(turn);
  }

  function smash(touches: Touches, jolt: number) {
    const strength = Math.min(1, (jolt - 2) / 10);
    spot.set(0, 0, 0);
    for (const t of touches) spot.add(t as unknown as THREE.Vector3);
    spot.divideScalar(touches.length);
    inside(spot);
    localPush.copy(push).applyQuaternion(turn);
    const broken = car.crash(local, localPush, strength);
    const fresh = sinceCrash > 0.15;
    sinceCrash = 0;
    if (fresh) sounds.crash(strength, broken.length > 0);
    // The camera flies on for a moment while the car already stands, and time holds its breath
    rig.bump(0.05 + strength * 0.3, -push.x * 0.5, -Math.max(0, push.y) * 0.4, -push.z * 0.5);
    if (fresh && strength > 0.3 && !calm) halt = 0.05 + strength * 0.09;
    const out = localPush.copy(push).normalize();
    if (strength > 0.12) particles.sparks(spot.x, spot.y, spot.z, out, Math.round(8 + strength * 42));
    particles.splinters(spot.x, spot.y, spot.z, out, Math.round(strength * 16), [paint.hex, "#17131c", paint.hex, "#b9b4ae"]);
    if (strength > 0.25) for (let i = 0; i < 6; i++) particles.dust(spot.x, spot.y, spot.z, "#cdb8a4", 1.1);
    for (const at of broken) {
      const where = at.clone().applyQuaternion(vehicle.body.rotation() as THREE.Quaternion).add(vehicle.body.translation() as THREE.Vector3);
      particles.splinters(where.x, where.y, where.z, out, 14, ["#eef6fa", "#cfe3ea"]);
    }
    for (const part of car.shaken(local, strength)) {
      part.on = part.mesh.visible = false;
      const mesh = part.mesh.clone();
      const place = part.home.clone().applyQuaternion(vehicle.body.rotation() as THREE.Quaternion).add(vehicle.body.translation() as THREE.Vector3);
      const { x, y, z } = part.half;
      const prop = world.props.add("debris", "metal", RAPIER.ColliderDesc.cuboid(x, y, z), part.mass, place, 0, Props.mesh(mesh));
      prop.body.setRotation(vehicle.body.rotation(), true);
      prop.prevQ.copy(vehicle.body.rotation());
      // It keeps the speed the car had before the hit
      const throwOut = () => (Math.random() - 0.5) * (2 + strength * 5);
      prop.body.setLinvel({ x: prevV.x * 0.8 + throwOut(), y: 2 + strength * 4 * Math.random(), z: prevV.z * 0.8 + throwOut() }, true);
      prop.body.setAngvel({ x: throwOut() * 1.6, y: throwOut() * 1.6, z: throwOut() * 1.6 }, true);
      mesh.visible = true;
      debris.push(mesh);
      scene.add(mesh);
    }
    if (car.damage > 0.45 && !warned && playing) {
      warned = true;
      ui.toast("Press R for a new one", 4500);
      note("crash");
    }
  }

  /** Bodywork sliding along something hard: sparks, noise, scratches */
  function drag(touches: Touches, speed: number) {
    sinceCrash += STEP;
    sinceDrag += STEP;
    const hard = speed < 2.5 ? [] : touches.filter((t) => t.solid && !DUNES.some(([x, z, r]) => Math.hypot(x - t.x, z - t.z) < r + 0.5));
    sounds.scrape(hard.length ? Math.min(1, speed / 12) : 0);
    if (!hard.length) return;
    const t = hard[Math.floor(Math.random() * hard.length)];
    push.set(prevV.x, 0, prevV.z).multiplyScalar(-0.03);
    if (Math.random() < speed / 14) particles.sparks(t.x, t.y, t.z, push, 3);
    if (sinceDrag > 0.2) {
      sinceDrag = 0;
      inside(spot.set(t.x, t.y, t.z));
      localPush.set(-local.x, 0, -local.z);
      car.crash(local, localPush, 0.02);
    }
  }

  /** Legacy crates that are about to go off, and in how many seconds */
  const fuses = new Map<Prop, number>();
  const LEGACY_LINES = ["Legacy code. Handle with care", "It worked on my machine", "Should have written tests", "Rolling back to production…"];
  let blasts = 0;

  function burnFuses() {
    shared.uFlash.value.z *= 0.86;
    for (const [prop, left] of fuses) {
      if (left > 0) {
        fuses.set(prop, left - STEP);
        continue;
      }
      fuses.delete(prop);
      const at = new THREE.Vector3().copy(prop.body.translation());
      world.props.hide(prop);
      const d = at.distanceTo(carPosition);
      const near = Math.max(0, 1 - d / 40);
      particles.blast(at.x, at.y, at.z);
      sounds.boom(near);
      rig.bump(near * near * 0.6);
      shared.uFlash.value.set(at.x, at.z, 1);
      world.props.blast(at, 9, 13);
      // One takes the others along
      for (const other of world.props.list) {
        if (other.group !== "legacy" || !other.body.isEnabled() || fuses.has(other)) continue;
        if (at.distanceTo(other.body.translation() as THREE.Vector3) < 5) fuses.set(other, 0.08 + Math.random() * 0.3);
      }
      if (d < 8) {
        const power = 1 - d / 8;
        push.copy(carPosition).sub(at).setY(0).normalize().multiplyScalar(5.5 * power).setY(5 * power);
        const v = vehicle.body.linvel();
        vehicle.body.setLinvel({ x: v.x + push.x, y: v.y + push.y, z: v.z + push.z }, true);
        const spin = () => (Math.random() - 0.5) * 3.2 * power;
        vehicle.body.setAngvel({ x: spin(), y: spin(), z: spin() }, true);
        prevV.copy(vehicle.body.linvel());
        const side = at.clone().sub(carPosition).setLength(1.1).add(carPosition);
        smash([{ x: side.x, y: side.y, z: side.z, solid: false }], 3 + power * 6);
      }
      note("legacy");
      if (playing && blasts++ % 3 === 0) ui.toast(LEGACY_LINES[Math.floor(blasts / 3) % LEGACY_LINES.length]);
    }
  }

  /** Lightning close to the car: toys jump, earth flies */
  function struckBy(x: number, z: number) {
    const y = groundHeight(x, z);
    if (y < SEA_LEVEL) {
      particles.splash(x, z);
      return;
    }
    particles.sparks(x, y + 0.2, z, push.set(0, 1, 0), 46);
    for (let i = 0; i < 14; i++) particles.dust(x + (Math.random() - 0.5) * 1.6, y + 0.1, z + (Math.random() - 0.5) * 1.6, "#6d6272", 1.7);
    world.props.blast(new THREE.Vector3(x, y - 0.4, z), 6, 8);
    if (Math.hypot(x - carPosition.x, z - carPosition.z) < 3) note("bolt");
    rig.bump(Math.max(0, 0.22 - Math.hypot(x - carPosition.x, z - carPosition.z) * 0.006));
  }

  // ---- one physics step

  function step() {
    world.props.beforeStep();
    prevP.copy(vehicle.body.translation());
    prevQ.copy(vehicle.body.rotation());
    const wish = input.read(vehicle.heading(), vehicle.speed);
    // Dirt and a wet road hold a little less than dry asphalt, snow a lot less
    vehicle.slick = Math.max(shared.uCover.value, onHard(prevP.x, prevP.z) ? 0 : 0.25, shared.uWet.value * 0.3);
    vehicle.update(wish);
    if (playing && whirl.carry(vehicle.body, 3.4, STEP) > 0.3) note("whirl");
    // Nobody sees what it throws about far away
    if (whirl.group.position.distanceTo(carPosition) < 45) for (const p of world.props.list) if (p.body.isEnabled()) whirl.carry(p.body, 3.6, STEP);
    physics.step(events);
    if (vehicle.hopped) {
      // Not a jolt from outside
      prevV.y += vehicle.hopped;
      const power = Math.min(1, vehicle.hopped / 5.8);
      sounds.hop(power);
      for (let i = 0; i < 4 + power * 8; i++) particles.dust(prevP.x + (Math.random() - 0.5) * 2, prevP.y - 0.55, prevP.z + (Math.random() - 0.5) * 2, "#d9c8b4", 0.9 + power * 0.5);
    }

    const p = vehicle.body.translation();
    const v = vehicle.body.linvel();

    events.drainContactForceEvents((e) => {
      const prop = world.props.byCollider.get(e.collider1()) ?? world.props.byCollider.get(e.collider2());
      if (!prop) return;
      sounds.hit(prop.sound, Math.min(1, e.totalForceMagnitude() / (prop.body.mass() * 2500)));
      if (prop.group === "legacy" && !fuses.has(prop) && e.totalForceMagnitude() > prop.body.mass() * 260) fuses.set(prop, 0.05);
    });
    // Sudden change of speed: the car hit something, or landed
    push.set(v.x - prevV.x, v.y - prevV.y, v.z - prevV.z);
    const jolt = push.length();
    const touches = vehicle.touches();
    if (playing && touches.some((t) => Math.hypot(t.x - GLOBE.x, t.z - GLOBE.z) < 1.9) && world.globe.bump()) {
      snow.start();
      sounds.bells();
      ui.toast("Let it snow!", 3000);
      note("snow");
    }
    const thrown = Math.hypot(push.x, push.z);
    const lift = touches.length && thrown > 2.4 && sinceCrash > 0.25 ? vehicle.recoil(push.x, push.z) : 0;
    if (touches.length && jolt > 2.4) smash(touches, jolt);
    else if (jolt > 2.6) {
      sounds.hit("thud", Math.min(1, jolt / 12));
      rig.bump(jolt * 0.018, 0, -Math.max(0, push.y) * 0.5);
    }
    drag(touches, Math.hypot(v.x, v.z));
    burnFuses();
    prevV.set(v.x, v.y + lift, v.z);

    if (vehicle.grounded === 0) airborne += STEP;
    else {
      if (airborne > 0.35 && p.y > 0) for (let i = 0; i < 9; i++) particles.dust(p.x + (Math.random() - 0.5) * 2, p.y - RIDE_HEIGHT + 0.15, p.z + (Math.random() - 0.5) * 2, undefined, 1.3);
      if (airborne > 1.1 && playing) {
        ui.toast(`${airborne.toFixed(1)} s in the air`);
        note("jump");
      }
      airborne = 0;
    }

    if (p.y > 0) last = { x: p.x, z: p.z };
    if (p.y < -0.9 && sunk === 0) {
      particles.splash(p.x, p.z);
      sounds.splash();
    }
    if (p.y < -0.9) {
      // Water stops the car long before it leaves the picture
      vehicle.body.setLinvel({ x: v.x * 0.93, y: Math.max(v.y, -1.2), z: v.z * 0.93 }, true);
      sunk += STEP;
      if (sunk > 0.9) {
        respawn();
        ui.toast("The 4x4 cannot swim");
        note("swim");
      }
    }
    // On its side or roof and not moving: help it up
    tipped = vehicle.upright() < 0.45 && Math.hypot(v.x, v.z) < 1.5 ? tipped + STEP : 0;
    if (tipped > 1.4) travel(p.x, p.z, vehicle.heading(), false);

    if (!playing) return wish;
    // Parked at the start line, or dropped there by the map: the clock waits until the car moves
    const time = lap.running || Math.abs(vehicle.speed) > 2 ? lap.update(p.x, p.z, STEP) : null;
    if (time !== null) {
      note("lap");
      const best = time === lap.best;
      if (best) store.set("lap", String(time));
      if (best || !tape.ready) {
        const lapse = tape.keep();
        if (lapse) store.set("ghost", lapse);
      }
      ui.toast(best ? `New best lap: ${time.toFixed(1)} s` : `Lap: ${time.toFixed(1)} s`, 4000);
      sounds.win();
      if (best) particles.confetti(p.x, 3, p.z);
    }
    tape.record(lap.running ? lap.time : null, p, vehicle.body.rotation());
    return wish;
  }

  // ---- what the things around the car are up to

  world.life.onNews = (news, x, z) => {
    const near = Math.max(0, 1 - Math.hypot(x - carPosition.x, z - carPosition.z) / 28);
    if (news === "birds") sounds.flutter(near);
    else if (news === "bark") sounds.bark(near);
    else if (news === "stamp") sounds.stamp(near);
    if (!playing) return;
    if (news === "red" || news === "go") sounds.beep(news === "go");
    else if (news === "friend") {
      sounds.bark(1);
      if (goals.reached("dog")) ui.toast("Good dog!");
      note("dog");
    } else if (news === "hoop") {
      if (!calm) shared.uFlash.value.set(x, z, 0.35);
      sounds.whoosh();
      note("hoop");
    }
  };

  // ---- things checked once per frame

  const letters = world.props.list.filter((p) => p.group === "letters").length;

  function visit(speed: number) {
    let near: Place | null = null;
    for (const p of places) if (Math.hypot(p.x - carPosition.x, p.z - carPosition.z) < PAD_RADIUS) near = p;
    if (near !== active) {
      active = near;
      world.setActivePad(near?.id ?? null);
      ui.showPlace(near);
      if (near) sounds.tick();
      if (near && READABLE.includes(near.id)) note("read", near.id);
      if (near?.id === "education" && !calm) world.life.throwCaps();
    }
    if (world.openChest(carPosition.x, carPosition.z)) {
      ui.toast("Treasure! Somebody waded all the way out here", 4000);
      sounds.win();
      particles.confetti(CHEST.x, 1.2, CHEST.z);
      note("treasure");
    }
    if (environment.night > 0.7 && Math.hypot(LIGHTHOUSE.x - carPosition.x, LIGHTHOUSE.z - carPosition.z) < 9) note("light");
    if (!goals.reached("name") && world.props.fallen("letters") === letters) note("name");
    world.coffees.forEach((c, i) => {
      if (c.taken || Math.hypot(c.x - carPosition.x, c.y - carPosition.y, c.z - carPosition.z) > 2.1) return;
      c.taken = true;
      c.mesh.visible = false;
      found++;
      ui.coffees(found, world.coffees.length);
      particles.confetti(c.x, c.y, c.z, 14);
      sounds.coffee(found);
      note("coffee", String(i));
      if (found === world.coffees.length) {
        ui.toast("All ten coffees. You would fit right in.", 5000);
        particles.confetti(c.x, c.y + 1, c.z, 110);
        sounds.win();
      }
    });
    if (!struck && world.props.fallen("bowling-pins") === 10) {
      struck = true;
      ui.toast("All ten bugs fixed!", 4000);
      note("strike");
      particles.confetti(57, 2, -12, 110);
      world.life.bulbs.celebrate(7);
      sounds.win();
    }
    return speed < 6;
  }

  /** The body scanner beside the ring road */
  function checkUp(dt: number, speed: number) {
    const { scanner } = world;
    const news = scanner.update(dt, carPosition, vehicle.heading(), playing ? speed : 99);
    if (news === "knock") sounds.knock(knocks++);
    else if (news === "start") sounds.tick();
    else if (news === "fast") ui.toast("Too fast for a scan. Stop inside the ring");
    else if (news === "left") ui.toast("Scan cancelled. Hold still next time");
    else if (news === "done") {
      const report = checkup({
        damage: car.damage, lost: car.parts.filter((p) => !p.on).map((p) => p.name),
        lamps: car.lamps.filter((l) => l.broken).length, found, coffees: world.coffees.length,
      });
      scanner.show(report);
      sounds.result(report.well);
      note("scan");
    }
    const looking = scanner.stage !== "idle";
    if (looking) xray.render(found, scanner.turn);
    rig.show = looking && speed < 2 ? [SCANNER.x + 3.6, 2.1, SCANNER.z, 0.47] : null;
  }

  // Letters, walls and barrels build themselves up again behind the player's back
  setInterval(() => world.props.tidy(carPosition.x, carPosition.z, 62, ["letters", "keys", "bricks", "barrels", "benches", "wood-crates", "legacy", "caps"]), 1500);

  let knocks = 0;
  let dustDue = 0;
  function trail(dt: number, boost: boolean) {
    // Nothing dusty about a pond
    if (vehicle.grounded < 2 || carPosition.y - RIDE_HEIGHT < SEA_LEVEL + 0.1 || world.brook.at(carPosition.x, carPosition.z)) return;
    const v = Math.abs(vehicle.speed);
    const white = shared.uCover.value > 0.5;
    const offRoad = white || !onHard(carPosition.x, carPosition.z);
    const rate = (vehicle.sliding ? 30 + vehicle.skid * 70 : 0) + (offRoad && v > 3 ? v * 1.5 : 0) + (boost && v > 4 ? 16 : 0);
    dustDue += rate * dt;
    const h = vehicle.heading();
    while (dustDue > 1) {
      dustDue--;
      const side = Math.random() < 0.5 ? 0.78 : -0.78;
      particles.dust(
        carPosition.x + Math.cos(h) * side - Math.sin(h) * 1.2, carPosition.y - RIDE_HEIGHT + 0.12, carPosition.z - Math.sin(h) * side - Math.cos(h) * 1.2,
        white ? "#e6ecff" : offRoad ? "#d9a47a" : vehicle.sliding ? "#cfc8d4" : "#a79bab", 1 + vehicle.skid * 0.7
      );
    }
  }

  let smokeDue = 0;
  function fumes(dt: number) {
    if (car.damage < 0.4) return;
    smokeDue += dt * (6 + car.damage * 16);
    while (smokeDue > 1) {
      smokeDue--;
      spot.set(0, 0.72, 1.05).applyQuaternion(car.group.quaternion).add(carPosition);
      particles.smoke(spot.x, spot.y, spot.z, (car.damage - 0.4) / 0.6);
    }
  }

  /** Mud, spray and washing */
  function weather(dt: number) {
    const v = vehicle.body.linvel();
    const speed = Math.hypot(v.x, v.z);
    let wading = false;
    for (let i = 0; i < 4; i++) {
      const c = vehicle.contact(i);
      if (!c) continue;
      // Wet road: tyres throw up a little water
      if (shared.uWet.value > 0.4 && c.y > -0.3 && c.y < 0.1 && Math.random() < (speed - 4) * dt * 1.4 * shared.uWet.value) particles.spray(c.x, c.y + 0.05, c.z, v.x, v.z, 0.12 + speed * 0.02);
      const pool = c.y > -0.3 ? world.brook.at(c.x, c.z) : null;
      if (pool && c.y < pool.level - 0.06) {
        wading = true;
        if (Math.random() < speed * dt * 9) particles.spray(c.x, pool.level, c.z, v.x, v.z, 0.3 + speed * 0.06);
      }
      if (c.y > -0.78) continue;
      wading = true;
      if (Math.random() < speed * dt * 9) particles.spray(c.x, -0.7, c.z, v.x, v.z, 0.4 + speed * 0.07);
    }
    car.paint.drive(vehicle.grounded && !onHard(carPosition.x, carPosition.z) ? speed * dt * (1 - shared.uCover.value) : 0, wading, dt);
    car.paint.snow(environment.snow, speed, dt);
    car.paint.reflect(scene.environment, scene.environmentIntensity * 1.9);
  }

  // ---- loop

  let before = performance.now();
  let pending = 0;
  let time = 0;
  let wish = NO_INPUT;

  /** Photo mode: nothing moves but the light and the camera */
  function still() {
    photo.update();
    ghost.group.visible = false;
    environment.update(time, 0, photo.focus);
    rain.update(environment.rain, 0, 0);
    snow.update(environment.snow, environment.night, 0);
    car.setNight(environment.night);
    world.setNight(environment.night);
    car.paint.reflect(scene.environment, scene.environmentIntensity * 1.9);
    grass.update(photo.focus, photo.camera.position);
    ground.fine = LEVELS[pace.level].relief;
    ground.update(photo.focus, photo.camera.position, 0);
    draw();
  }

  /** One picture, sharper than the screen where the machine can do that */
  function shoot(width: number, develop: (canvas: HTMLCanvasElement) => void) {
    const ratio = renderer.getPixelRatio();
    if (!ui.touch) renderer.setPixelRatio(Math.max(ratio, width / innerWidth));
    resize();
    still();
    develop(canvas);
    renderer.setPixelRatio(ratio);
    resize();
    still();
  }

  function frame(dt: number) {
    if (photo.open) return still();
    const real = dt;
    if (halt > 0) {
      halt -= real;
      dt *= 0.2;
    }
    time += dt;
    pending = Math.min(pending + dt, STEP * 6);
    while (pending >= STEP) {
      wish = step();
      pending -= STEP;
    }
    const alpha = pending / STEP;
    car.group.position.lerpVectors(prevP, carPosition.copy(vehicle.body.translation()), alpha);
    car.group.quaternion.slerpQuaternions(prevQ, new THREE.Quaternion().copy(vehicle.body.rotation()), alpha);
    carPosition.copy(car.group.position);
    world.props.draw(alpha);

    const v = vehicle.body.linvel();
    const parked = playing ? visit(Math.hypot(v.x, v.z)) : false;
    const lapTime = lap.running ? lap.time : null;
    checkUp(dt, Math.hypot(v.x, v.z));
    if (playing) ui.lap(lapTime, lapTime !== null && lapTime > 1.5 ? tape.gap(carPosition.x, carPosition.z, v.x, v.z, lapTime) : null);
    ghost.update(lapTime === null ? null : Math.max(0, lapTime + (alpha - 1) * STEP), tape, carPosition);
    car.update(vehicle, wish.brake || (wish.throttle < 0 && vehicle.speed > 0.5), dt);
    trail(dt, wish.boost);
    fumes(dt);
    weather(dt);
    particles.update(dt);
    world.update(time, dt, active?.id ?? null, carPosition, v, rig.camera, (x, z, power) => particles.splash(x, z, 0.45 * power), dig);
    sounds.drive(vehicle.speed, wish.throttle, shared.uCover.value < 0.5 ? vehicle.skid : 0, vehicle.grounded > 1);
    rig.update(carPosition, v, active, parked, time, real);
    map.update(rig.camera, carPosition, vehicle.heading(), dt);
    const bolt = storm.update(dt, playing ? environment.rain : 0, carPosition, rig.yaw);
    if (bolt) struckBy(bolt.x, bolt.z);
    environment.flash = storm.flash;
    const { x: wx, z: wz } = whirl.group.position;
    const off = Math.hypot(wx - carPosition.x, wz - carPosition.z);
    if (whirl.update(dt, environment.rain) && off < 50) particles.splash(wx + (Math.random() - 0.5) * 3, wz + (Math.random() - 0.5) * 3, 0.5);
    sounds.gale(whirl.power * Math.max(0, 1 - off / 32));
    environment.extraSnow = snow.extra;
    environment.update(time, dt, rig.focus, map.above);
    const thaw = snow.update(environment.snow, environment.night, dt);
    rain.update(environment.rain, thaw, dt);
    sounds.rain(environment.rain);
    sounds.fresh(
      Math.max(0, 1 - Math.hypot(FOOT.x - carPosition.x, FOOT.z - carPosition.z) / 24),
      Math.max(0, 1 - freshWater(carPosition.x, carPosition.z)[0] / 9, 0.8 - Math.max(0, inlandWater(carPosition.x, carPosition.z)[0] * -0.08)),
    );
    sounds.around(
      THREE.MathUtils.smoothstep(outerCoast(carPosition.x, carPosition.z), -26, -2),
      Math.max(0, 1 - Math.hypot(FIRE.x - carPosition.x, FIRE.z - carPosition.z) / 13),
      environment.night, Math.max(environment.rain, environment.snow, shared.uCover.value), dt,
    );
    car.setNight(environment.night);
    world.setNight(environment.night);
    shared.uCar.value.copy(carPosition);
    grass.update(rig.focus, rig.camera.position);
    ground.fine = LEVELS[pace.level].relief;
    ground.update(rig.focus, rig.camera.position, map.above);
    grass.mesh.visible = map.above < 0.8;
    for (let i = 0; i < 4; i++) {
      const c = vehicle.contact(i);
      if (c && c.y > -0.7 && deckHeight(c.x, c.z) === null) tracks.wheel(i, c.x, c.z, 1, shared.uCover.value < 0.5 && (vehicle.sliding || (wish.brake && Math.abs(vehicle.speed) > 3)) ? 1 : 0);
      else tracks.lift(i);
    }
    tracks.render(dt);
    draw();
  }

  const unmirrored: THREE.Object3D[] = [];

  function draw() {
    renderer.info.reset();
    const { post: polish, soft, mirror } = LEVELS[pace.level];
    const eye = photo.open ? photo.camera : rig.camera;
    if (mirror && map.above < 0.5) world.brook.mirror.render(renderer, scene, eye, unmirrored);
    else world.brook.mirror.uniforms.uMirrored.value = 0;
    if (photo.open) return post.render(scene, photo.camera, environment.mood, 0, 0, time, photo.lens);
    if (polish) post.render(scene, rig.camera, environment.mood, soft * (1 - map.above), map.above, time);
    else renderer.render(scene, rig.camera);
  }

  /** Sand that a crab throws up */
  function dig(x: number, y: number, z: number) {
    for (let i = 0; i < 5; i++) particles.dust(x + (Math.random() - 0.5) * 0.5, y + 0.1, z + (Math.random() - 0.5) * 0.5, "#e2bd92", 0.6);
  }

  /** Draws everything once, also what is hidden or out of sight, so that driving never has to wait for it */
  function warmUp() {
    const restore: (() => void)[] = [];
    scene.traverse((o) => {
      const { visible, frustumCulled } = o;
      restore.push(() => Object.assign(o, { visible, frustumCulled }));
      o.visible = true;
      o.frustumCulled = false;
    });
    draw();
    for (const undo of restore) undo();
  }

  const terrain = await land;
  shareLand(terrain);
  world.addGround(terrain.shape);
  const ground = new Ground(terrain.shape);
  scene.add(ground.group);
  // The pond is too small to show these, and its water cannot read the picture while that is being drawn
  unmirrored.push(world.brook.water, ground.group, grass.mesh, rain.group, snow.mesh, storm.mesh, environment.water);

  // Compile shaders and upload everything before the start button lights up
  await post.compile(scene, rig.camera);
  car.group.visible = false;
  environment.bakeBounce(renderer);
  car.group.visible = true;
  frame(STEP);
  xray.render(found, 0);
  warmUp();

  const backlog = new Backlog(gl as WebGL2RenderingContext);
  renderer.setAnimationLoop((now) => {
    if (backlog.full) return;
    const ms = now - before;
    before = now;
    if (!photo.open && pace.tick(ms)) applyLevel();
    frame(Math.min(0.1, Math.max(0, ms / 1000)));
    backlog.mark();
  });
  document.addEventListener("visibilitychange", () => sounds.pause(document.hidden));

  ui.ready(() => {
    playing = true;
    input.enabled = !ui.dialogOpen;
    sounds.start();
    rig.begin();
    setTimeout(() => ui.toast("Drive onto a ring to stop and read", 5000), 1800);
  });

  // The day's sky stands in until this one is there
  loadReflection(renderer, "night").then((sky) => environment.setReflection("night", sky), console.warn);

  if (import.meta.env.DEV) {
    // For checking the game from a script: run frames without waiting for the screen
    Object.assign(window, {
      drive: { vehicle, world, input, ui, rig, lap, renderer, scene, car, grass, travel, environment, post, pace, applyLevel, goals, note, particles, map, photo, rain, snow, storm, whirl, ground, tape, ghost, sounds, run: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) frame(STEP); }, state: () => ({ active: active?.id, found, level: pace.level, playing }) },
    });
  }
}
