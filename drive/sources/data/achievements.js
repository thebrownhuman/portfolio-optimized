import { TRACK } from '../Game/Land/content.js'
import { EXPLOSIVES } from '../Game/Land/stunts.js'
import labData from './lab.js'
import projectsData from './projects.js'
import { cars } from './cars.js'

/** Points that make a drift worth an achievement */
export const DRIFT_GOAL = 2500

export default
[
    [
        'landingLeave',
        'I’m going on an adventure!',
        'Get out of the landing area.',
        1
    ],
    [
        'areas',
        'Traveler',
        'Visit every area.',
        11,
        true // Unique
    ],
    [
        'cars',
        'Just one more test drive',
        'Drive every car of the <strong>garage</strong>.',
        cars.length,
        true // Unique
    ],
    [
        'drift',
        'Sideways is a direction',
        `Score ${DRIFT_GOAL.toLocaleString('en')} points in a single drift.`,
        1
    ],
    [
        'projects',
        'But can you fix the wifi?',
        'Check every project in the <strong>projects</strong> area.',
        projectsData.length,
        true // Unique
    ],
    [
        'lab',
        'I\'m a bit of a scientist myself',
        'Knock every skill off its stack in the <strong>old town</strong>.',
        labData.length,
        true // Unique
    ],
    [
        'cookie',
        'Wake & bake',
        'Accept <strong>1</strong> cookies.',
        1
    ],
    [
        'cookie',
        'Making some dough',
        'Accept <strong>10</strong> cookies.',
        10
    ],
    [
        'cookie',
        'So baked right now',
        'Accept <strong>100</strong> cookies.',
        100
    ],
    [
        'cookie',
        'Cookie Clicker',
        'Accept <strong>1000</strong> cookies.',
        1000
    ],
    [
        'whisper',
        'It\'s About Sending A Message',
        'Post a whisper.',
        1
    ],
    [
        'sea',
        'Under the sea',
        'Go make friend with the fishes.',
        1
    ],
    [
        'upsideDown',
        'Turtle',
        'Get upside down.',
        1
    ],
    [
        'frontFlip',
        'Teeth first',
        'Do a front flip and land on your 4 wheels.',
        1
    ],
    [
        'backFlip',
        'Flip of faith',
        'Do a back flip and land on your 4 wheels.',
        1
    ],
    [
        'suspensions',
        'Lowrider',
        'Use the vehicle suspensions.',
        4
    ],
    [
        'honk',
        'Honk',
        'Honk like you are stuck at Silk Board junction.',
        10
    ],
    [
        'explosiveCrates',
        'Great Explosion Murder God Dynamight',
        'Blow up every explosive crate.',
        EXPLOSIVES.length,
        true // Unique
    ],
    [
        'goHigh',
        'Limit the sky',
        'Drive to the top of the <strong>snow mountain</strong>.',
        13
    ],
    [
        'strike',
        'Let\'s go bowling',
        'Accomplished a strike.',
        1
    ],
    [
        'circuitFinish',
        'Participation medal',
        'Finish a race.',
        1
    ],
    [
        'circuitFinishFast',
        'KA-CHOW!',
        `Finish a race in less than <strong>${TRACK.fast}s</strong>.`,
        1
    ],
    [
        'circuitLeaderboard',
        'Early Bird gets the Worm',
        'Make it to the leaderboard.',
        1
    ],
    [
        'fullDay',
        'Don’t you have work to do?',
        'Spend a full day cycle here in one go.',
        1
    ],
    [
        'distanceDriven',
        'Baby step',
        'Drive 1km.',
        1
    ],
    [
        'distanceDriven',
        'Are we there yet?',
        'Drive 10km.',
        10
    ],
    [
        'distanceDriven',
        'Honey, I’m home!',
        'Drive 100km.',
        100
    ],
    [
        'sacrifice',
        'One for the god of Chaos',
        'Sacrifice yourself into the <strong>altar</strong>.',
        1
    ],
    [
        'cataclysm',
        'Witness me!',
        'Witness a cataclysm',
        1
    ],
    [
        'weatherSnow',
        'Do you want to build a snowman?',
        'Witness snowy weather.',
        1
    ],
    [
        'weatherRain',
        'I’m singing in the rain',
        'Witness a rainy weather.',
        1
    ],
    [
        'lightning',
        '1.21 Gigawatts!',
        'Get hit by a lightning.',
        1
    ],
    [
        'waterfall',
        'Gamer instinct',
        'Drive into the waterfall. What did you expect? A treasure?',
        1
    ],
    [
        'reset',
        'Clean your room',
        'Put back everything as it was.',
        1
    ],
    [
        'konami',
        'Up up down down…',
        'You know the rest.',
        1
    ],
    [
        'debug',
        'It\'s not a bug, it\'s a feature',
        'Access the debug UI.',
        1
    ],
    [
        'hacker',
        'Hacker',
        'This one can’t be achieved.',
        1
    ],
]
