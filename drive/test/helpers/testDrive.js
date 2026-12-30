import * as RAPIER from '@dimforge/rapier3d'
import { Events } from '../../sources/Game/Events.js'
import { Physics } from '../../sources/Game/Physics/Physics.js'
import { PhysicsVehicle } from '../../sources/Game/Physics/PhysicsVehicle.js'
import { Water } from '../../sources/Game/Water.js'

const SCALE = 2 // How much faster the time of the game goes, see Ticker

/**
 * The physics of the game with one car on a large flat floor, without anything to look at.
 * Expects Game.js to be mocked: `vi.mock('.../Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))`
 */
export function testDrive(car, { slope = 0 } = {})
{
    const game = globalThis.testGame = {
        RAPIER,
        debug: { active: false },
        cars: { current: car, tuned: car },
        ticker: { events: new Events(), delta: 1 / 60, deltaScaled: SCALE / 60, elapsed: 0, elapsedScaled: 0, defaultScale: SCALE, scale: SCALE },
        world: {},
        audio: { groups: new Map() },
        player: { accelerating: 0, steering: 0, braking: 0, boosting: 0, drifting: false, suspensions: [ 'low', 'low', 'low', 'low' ] },
    }

    game.water = new Water()
    game.physics = new Physics()
    game.objects = { add: (visual, physical) => ({ physical: game.physics.getPhysical(physical) }) }
    game.physics.getPhysical({
        type: 'fixed',
        friction: 0.25,
        restitution: 0,
        rotation: { x: Math.sin(slope / 2), y: 0, z: 0, w: Math.cos(slope / 2) },
        colliders: [ { shape: 'cuboid', parameters: [ 2000, 1, 2000 ], position: { x: 0, y: - 1, z: 0 }, category: 'floor' } ],
    })

    const vehicle = new PhysicsVehicle()
    vehicle.wheels.items.forEach(wheel => wheel.lastTouchTime = - 1)

    /** Lets time go by and returns what the car did in each frame */
    const drive = (seconds, controls = {}, fps = 60) =>
    {
        Object.assign(game.player, controls)
        const frames = []

        for(let i = 0; i < seconds * fps; i++)
        {
            // Screens are never exactly on time
            const delta = 1 / fps * (1 + Math.sin(i * 7.3) * 0.08)
            Object.assign(game.ticker, { delta, deltaScaled: delta * SCALE, elapsed: game.ticker.elapsed + delta, elapsedScaled: game.ticker.elapsedScaled + delta * SCALE })
            game.ticker.events.trigger('tick')

            const { x, y, z } = vehicle.position
            frames.push({ x, y, z, yaw: vehicle.yRotation, up: vehicle.upward.y, speed: vehicle.xzSpeed })
        }

        return frames
    }

    return { game, vehicle, drive }
}
