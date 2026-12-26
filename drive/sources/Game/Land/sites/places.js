import { BOARDS, CAMP, CRATES, DEPARTURE, FACING, LEAN, NAME, placeBoards } from '../content.js'

/** Frames of the boards that carry the résumé. What is written on them comes from World/Places */
export function buildPlaces(site)
{
    const { kit, height } = site

    const frames = { career: monument, projects: billboard, links: beachBoard, landing: monument }
    for(const kind of Object.keys(BOARDS))
    {
        for(const board of placeBoards(kind, height))
        {
            site.take(board.x, board.z, board.angle, board.width + 1.6, 2.6)
            keepClear(site, board, kind === 'projects' ? 14 : 7)
            kit.at(board.x, board.y, board.z, board.angle, () => frames[kind](kit, board))
        }
    }

    for(const { x, z } of NAME.places)
        site.take(x, z, FACING, 13, 2)

    const { x, z } = CRATES.middle
    site.take(x, z, FACING, CRATES.size * 5.4, CRATES.size * 2)

    putBillboard(site, DEPARTURE)

    for(const [ name, build ] of Object.entries({ controls: sign, map: mapTable, fire: campfire }))
    {
        const place = CAMP[name]
        site.take(place.x, place.z, place.angle, 2.4, 2.4)
        kit.at(place.x, height(place.x, place.z), place.z, place.angle, () => build(kit))
    }
}

/** Nothing tall may stand between the board and the camera */
function keepClear(site, { x, z, angle, width }, clear)
{
    const away = (1 + clear) / 2 * Math.SQRT1_2
    site.take(x + away, z + away, angle, width + 2.4, clear - 1)
}

/** Single one, that stands `clearance` metres above the ground */
export function putBillboard(site, board)
{
    const { x, z, angle, width, clearance } = board
    const low = site.height(x, z)
    site.take(x, z, angle, width + 1, 3)
    keepClear(site, board, 7)
    site.kit.at(x, low + clearance, z, angle, () => billboard(site.kit, { ...board, y: low + clearance, low }))
}

/** Post with a few arrows on it */
function sign(kit)
{
    kit.cylinder(0, - 0.2, 0, 0.07, 0.09, 1.95, '#7a5632', 'wood', { sides: 8 })
    for(const [ y, ry, side, color ] of [ [ 1.38, 0.25, 1, '#1c6b72' ], [ 1.02, - 0.35, - 1, '#c2703d' ], [ 0.68, 0.1, 1, '#d9a441' ] ])
    {
        kit.box(side * 0.26 * Math.cos(ry), y, 0.1 - side * 0.26 * Math.sin(ry), 0.9, 0.24, 0.06, color, 'wood', { ry, bottom: true })
        kit.box(side * 0.74 * Math.cos(ry), y + 0.035, 0.1 - side * 0.74 * Math.sin(ry), 0.17, 0.17, 0.058, color, 'wood', { ry, bottom: true })
    }
    kit.post(0, 0, 0, 0.12, 1.7)
}

/** Table under a small roof, the map lies on it */
function mapTable(kit)
{
    for(const x of [ - 0.8, 0.8 ])
    {
        kit.cylinder(x, - 0.2, - 0.25, 0.06, 0.075, 2.3, '#7a5632', 'wood', { sides: 8 })
        kit.cylinder(x, - 0.2, 0.4, 0.05, 0.06, 0.95, '#7a5632', 'wood', { sides: 8 })
    }
    kit.box(0, 0.86, 0.1, 1.85, 0.08, 1.15, '#8a6238', 'wood', { rx: 0.5, bottom: true })
    for(const side of [ - 1, 1 ])
        kit.box(0, 2.02, - 0.25 + side * 0.3, 2.3, 0.08, 0.78, '#1c6b72', 'tile', { rx: side * 0.55, bottom: true })
    kit.box(0, 1.86, - 0.2, 0.36, 0.1, 0.16, '#ffd9a0', 'glow', { bottom: true })
    kit.lamp(0, 1, 0.8, 4, '#ffc890', 0.8)
    kit.block(0, 0, 0, 1.8, 1, 1)
}

/** Ring of stones and three logs. The fire itself comes from World/Places */
function campfire(kit)
{
    for(let i = 0; i < 10; i++)
    {
        const angle = i / 10 * Math.PI * 2
        kit.rock(Math.cos(angle) * 0.75, 0.05, Math.sin(angle) * 0.75, 0.26, 0.17 + kit.random() * 0.07, 0.2, '#7d756b', { ry: - angle, detail: 1 })
    }
    kit.cylinder(0, - 0.02, 0, 0.62, 0.66, 0.05, '#2b2623', 'plain', { sides: 14 })
    for(const ry of [ 0.2, 2.2, 4.3 ])
        kit.tube([ [ Math.cos(ry) * 0.5, 0.06, Math.sin(ry) * 0.5 ], [ - Math.cos(ry) * 0.12, 0.42, - Math.sin(ry) * 0.12 ] ], 0.075, '#4a3322', 'wood', 7)
    kit.lamp(0, 0.4, 0, 8, '#ff9a4a', 1.6)
    kit.post(0, 0, 0, 0.7, 0.4)
}

/** Board that leans back: a box behind the picture */
function back(kit, { width, height }, border, color, stuff)
{
    const turn = { rx: - LEAN, bottom: true }
    kit.box(0, - border, - 0.12, width + border * 2, height + border * 2, 0.2, color, stuff, turn)

    // Edge around the picture
    const [ up, back ] = [ Math.cos(LEAN), - Math.sin(LEAN) ]
    const rim = (x, y, w, h) => kit.box(x, y * up, y * back + 0.02, w, h, 0.16, color, stuff, turn)
    rim(0, - border, width + border * 2, border)
    rim(0, height, width + border * 2, border)
    rim(- (width + border) / 2, 0, border, height)
    rim((width + border) / 2, 0, border, height)
}

/** Lamp on an arm that lights the board from above */
function spot(kit, x, { height })
{
    const top = [ height * Math.cos(LEAN), - height * Math.sin(LEAN) ]
    kit.tube([ [ x, top[0] + 0.05, top[1] - 0.1 ], [ x, top[0] + 0.5, top[1] ], [ x, top[0] + 0.52, top[1] + 0.75 ] ], 0.035, '#3b3f44', 'metal', 5)
    kit.box(x, top[0] + 0.4, top[1] + 0.82, 0.5, 0.12, 0.2, '#3b3f44', 'metal', { rx: 0.5, bottom: true })
    kit.box(x, top[0] + 0.375, top[1] + 0.84, 0.42, 0.04, 0.14, '#ffe3b8', 'glow', { rx: 0.5, bottom: true })
}

/** Wall of rammed earth with tiles and small domes, holds what was done at work */
function monument(kit, board)
{
    const { width, height, y, low } = board
    const foot = low - y - 0.5
    const [ clay, trim ] = [ '#c98f63', '#ecd6b0' ]
    const top = height * Math.cos(LEAN)

    back(kit, board, 0.14, '#6a4426', 'wood')
    kit.box(0, foot, - 0.55, width + 0.6, - foot + 0.02, 1.1, clay, 'stone')
    kit.box(0, foot + 0.02, 0.02, width + 0.3, - foot - 0.06, 0.12, '#1c6b72', 'tile')
    for(const side of [ - 1, 1 ])
    {
        const x = side * (width / 2 + 0.62)
        kit.box(x, foot, - 0.35, 0.86, top - foot + 0.35, 1.1, clay, 'plaster', { taper: 0.9 })
        kit.box(x, top + 0.35, - 0.35, 1, 0.16, 1.2, trim, 'plain', { bottom: true })
        kit.lathe(x, top + 0.51, - 0.35, [ [ 0.3, 0 ], [ 0.42, 0.16 ], [ 0.36, 0.42 ], [ 0.14, 0.68 ], [ 0.03, 0.84 ], [ 0.01, 1.05 ] ], '#d9a441', 'metal', { sides: 12 })
        kit.block(x, foot, - 0.35, 0.9, top - foot + 0.5, 1.1)
        kit.lamp(side * width * 0.3, 1, 1.6, 6, '#ffbe78', 0.9)
    }
    kit.block(0, foot, - 0.6, width + 0.4, top - foot, 0.9)
    spot(kit, - width * 0.28, board)
    spot(kit, width * 0.28, board)
}

/** Steel billboard like along a highway */
export function billboard(kit, board)
{
    const { width, height, y, low } = board
    const foot = low - y - 0.6
    const [ up, away ] = [ height * Math.cos(LEAN), - height * Math.sin(LEAN) ]

    back(kit, board, 0.1, '#2c3136', 'metal')
    for(const x of [ - width * 0.32, width * 0.32 ])
    {
        kit.tube([ [ x, foot, - 0.42 ], [ x, 0, - 0.42 ], [ x, up * 0.94, away * 0.94 - 0.32 ] ], 0.1, '#59616a', 'metal', 7)
        kit.tube([ [ x, foot, away - 1 ], [ x, up * 0.72, away * 0.72 - 0.34 ] ], 0.06, '#59616a', 'metal', 6)
        kit.tube([ [ x, 0.1, - 0.42 ], [ x, 0.7, away - 0.74 ] ], 0.045, '#59616a', 'metal', 5)
        kit.cylinder(x, foot, - 0.42, 0.34, 0.4, - foot - 0.28, '#8f8a80', 'plain', { sides: 10 })
    }
    for(const t of [ 0.15, 0.5, 0.85 ])
        kit.tube([ [ - width / 2, up * t, away * t - 0.28 ], [ width / 2, up * t, away * t - 0.28 ] ], 0.045, '#59616a', 'metal', 5)

    kit.block(0, foot, - 0.55, width, up - foot, 0.8)
    for(const x of [ - width / 3, 0, width / 3 ])
        spot(kit, x, board)
    kit.lamp(0, 1, 1.8, 7.5, '#dfe9ff', 0.9)
}

/** Board under a small roof of palm leaves */
function beachBoard(kit, board)
{
    const { width, height, y, low } = board
    const foot = low - y - 0.6
    const [ up, away ] = [ height * Math.cos(LEAN), - height * Math.sin(LEAN) ]

    back(kit, board, 0.12, '#8a6238', 'wood')
    for(const side of [ - 1, 1 ])
    {
        const x = side * (width / 2 + 0.24)
        kit.tube([ [ x, foot, 0 ], [ x, 0, - 0.1 ], [ x, up + 0.35, away - 0.1 ] ], [ 0.14, 0.13, 0.1 ], '#7a5632', 'wood', 8)
        kit.tube([ [ x, foot, away - 0.9 ], [ x, up * 0.8, away - 0.15 ] ], 0.07, '#7a5632', 'wood', 6)
        // Two slopes of the roof
        kit.box(0, up + 0.62, away - 0.1 + side * 0.36, width + 1.3, 0.12, 0.95, '#b99a5e', 'thatch', { rx: side * 0.62, bottom: true })
    }
    kit.block(0, foot, - 0.4, width + 0.5, up - foot, 0.7)
    kit.box(0, up + 0.12, 0.12 + away, 0.5, 0.1, 0.16, '#ffd9a0', 'glow', { bottom: true })
    kit.lamp(0, 1, 1.4, 6, '#ffc890', 1)
}
