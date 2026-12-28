/** The parts of the land, each worked out in a worker of its own. Starts with the page, long before the game is there */
const ORDERS = [ { part: 'ground' }, { part: 'town' }, { part: 'maps', from: 0, to: 0.5 }, { part: 'maps', from: 0.5, to: 1 } ]

let parts = null

export function orderLand()
{
    parts ??= ORDERS.map(order)
    return parts
}

function order(order)
{
    return new Promise((resolve, reject) =>
    {
        const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })

        worker.addEventListener('message', ({ data }) =>
        {
            // The first message brings the data, the second says that they are kept for the next visit
            if(data.isDone)
                worker.terminate()
            else
                resolve(data)
        })
        worker.addEventListener('error', event => reject(event.message))
        worker.postMessage(order)
    })
}
