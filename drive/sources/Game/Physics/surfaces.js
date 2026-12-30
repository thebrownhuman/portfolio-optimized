import { clamp, lerp, remapClamp } from '../utilities/maths.js'

/**
 * What each kind of ground does to a tyre.
 * grip: what it holds, compared to a road
 * drag: how much it brakes a car that rolls, in metres per second squared
 * sink: how deep the tyre goes in, in metres
 * rough: how far its stones and holes lift the tyre, in metres. They lie where they lie, so a parked car stands still
 */
export const SURFACES = {
    hard: { grip: 1, drag: 0, sink: 0, rough: 0 },
    earth: { grip: 1, drag: 0.3, sink: 0.012, rough: 0.016 }, // Where there is nothing else
    track: { grip: 1, drag: 0.12, sink: 0, rough: 0.012 },
    grass: { grip: 0.95, drag: 0.6, sink: 0.018, rough: 0.014 },
    rock: { grip: 1, drag: 0.1, sink: 0, rough: 0.024 },
    sand: { grip: 0.88, drag: 1.5, sink: 0.075, rough: 0.006 },
    snow: { grip: 0.62, drag: 1.2, sink: 0.09, rough: 0 },
}

export const MUD = { grip: 0.8, drag: 0.9, sink: 0.035 } // What rain makes of loose ground

export const WET = {
    road: 0.84, // Grip on a road in the rain
    lifts: [ 11, 24 ], // Speeds between which a tyre comes up onto the water of a puddle
    puddle: 0.4, // Grip up there
    drag: [ 0.2, 2.6 ], // Of a puddle, per metre per second and at most
}

export const DIG = {
    in: 0.9, // How fast a wheel that spins digs itself in, per second
    out: 2.5, // How fast it is out once the car rolls
    sink: 0.55, // How much deeper it is then, as a share
}

const LOOSE = [ 'track', 'grass', 'rock', 'sand' ]

/**
 * @param {object} ground From Land/underfoot.js
 * @param {number} offRoad What the car is made for, 1 is anything
 * @param {number} speed Of the car, in metres per second of game time
 * @param {number} wetness Of the ground
 * @param {number} dug How far the wheel has dug itself in, 0 to 1
 */
export function getFooting(ground, { offRoad = 1, speed = 0, wetness = 0, dug = 0 } = {})
{
    const { hard, snow, pool } = ground
    const footing = { grip: hard, drag: 0, sink: 0, rough: 0 }

    let left = 1 - hard
    const add = ({ grip, drag, sink, rough }, share) =>
    {
        footing.grip += grip * share
        footing.drag += drag * share
        footing.sink += sink * share
        footing.rough += rough * share
    }

    for(const name of LOOSE)
    {
        const share = Math.min(left, ground[name])
        add(SURFACES[name], share)
        left -= share
    }
    add(SURFACES.earth, left)

    // Sand gets firm when it is wet, all else that is loose gets soft
    const soft = (1 - hard) * wetness * (1 - ground.rock)
    const mud = soft * (1 - ground.sand) * (ground.track ? 0.6 : 1)
    footing.grip *= lerp(1, MUD.grip, mud) * lerp(1, WET.road, hard * wetness)
    footing.drag = lerp(footing.drag, footing.drag * 0.6, soft * ground.sand) + MUD.drag * mud
    footing.sink = lerp(footing.sink, footing.sink * 0.5, soft * ground.sand) + MUD.sink * mud

    // Snow lies on top of everything
    for(const key in footing)
        footing[key] = lerp(footing[key], SURFACES.snow[key], snow)

    // Tyres that are made for the road
    footing.grip *= lerp(offRoad, 1, hard * (1 - snow))
    const bogging = 2.2 - 1.4 * offRoad

    // A fast car stays on top of what is soft, wheels that spin dig themselves in
    const afloat = remapClamp(speed, 3, 16, 1, 0.55)
    footing.sink *= bogging * afloat * (1 + dug * DIG.sink)
    footing.drag *= bogging * afloat * (1 + dug * DIG.sink)

    // Puddles brake, and at some speed there is no road under the tyre any more
    footing.drag += pool * Math.min(WET.drag[0] * speed, WET.drag[1])
    footing.grip *= lerp(1, WET.puddle, pool * remapClamp(speed, ...WET.lifts, 0, 1))

    return footing
}

/** How far a wheel has dug itself in after some time. Only where it can sink */
export const getDug = (dug, { spin, sink, speed }, delta) =>
    clamp(dug + (spin > 0.2 && sink > 0.02 && speed < 2.5 ? spin * DIG.in : - DIG.out * remapClamp(speed, 0, 3, 0.1, 1)) * delta, 0, 1)

/** Stones and holes at a place, - 1 to 1 */
export const getBump = (x, z) =>
    (Math.sin(x * 1.9 + Math.sin(z * 1.3) * 1.7) + Math.sin(z * 2.3 + Math.sin(x * 1.1 + 2) * 1.9)) / 2
