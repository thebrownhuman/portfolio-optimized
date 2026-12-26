/**
 * Which balls touch at least one of the frustums (lists of planes that look inwards).
 *
 * `balls` holds x, y, z and radius of each. Their numbers go to the front of `found`, where the ones
 * of the last time still are.
 */
export function findVisible(balls, frustums, found, lastCount)
{
    let count = 0
    let isChanged = false

    for(let i = 0; i < balls.length / 4; i++)
    {
        const x = balls[i * 4    ]
        const y = balls[i * 4 + 1]
        const z = balls[i * 4 + 2]
        const radius = balls[i * 4 + 3]

        const isSeen = frustums.some(planes => planes.every(({ normal, constant }) => normal.x * x + normal.y * y + normal.z * z + constant >= - radius))
        if(!isSeen)
            continue

        if(found[count] !== i)
        {
            found[count] = i
            isChanged = true
        }
        count++
    }

    return { count, isChanged: isChanged || count !== lastCount }
}
