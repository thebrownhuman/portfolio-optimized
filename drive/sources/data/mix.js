/**
 * How loud each kind of sound may be, as a factor on its own volume. The engine leads: on the road, with
 * everything counted in, the others stay some 10 dB below it. The longest folder that fits a file counts.
 */
export const MIX = {
    '': 0.6,

    'vehicle/engine': 1,
    'vehicle/tyres': 0.65,
    'vehicle/energy': 0.25,
    'vehicle/water': 0.25,
    'vehicle/honk': 0.6,
    'vehicle/suspensions': 0.4,
    'vehicle/springs': 0.5,
    'vehicle/paint': 0.4,

    musics: 1.25, // Would drown in the engine
    clicks: 1,
    reveal: 0.7,

    hits: 0.4,
    explosions: 0.45,
    thunder: 0.4,
    achievements: 0.4,
    circuit: 0.5,
    'circuit/countdown': 0.9,
    bell: 0.5,
    mecanism: 0.5,
    stoneSlides: 0.5,

    birdTweets: 0.5,
    rooster: 0.3,
    wolf: 0.5,
    crickets: 0.5,
}

/** `path`: of the file, like `sounds/vehicle/tyres/tyre-slide-loop.wav` */
export function getLevel(path)
{
    const folders = path.replace(/^sounds\//, '').split('/').slice(0, - 1)
    while(folders.length > 0)
    {
        const level = MIX[folders.join('/')]
        if(level !== undefined)
            return level
        folders.pop()
    }

    return MIX['']
}
