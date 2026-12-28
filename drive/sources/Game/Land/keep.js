/**
 * Keeps what the workers found out, so that the next visit gets it at once. The name of the worker's file
 * changes with its code, which makes it the version. Whatever goes wrong here only costs time.
 */
const VERSION = self.location.pathname
const IS_KEEPING = import.meta.env.PROD

const wait = (request) => new Promise((resolve, reject) =>
{
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Blocked'))
})

let database = null

function open()
{
    const request = indexedDB.open('land', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('parts')

    return wait(request)
}

const nameOf = (order) => `${VERSION} ${JSON.stringify(order)}`

export async function getKept(order)
{
    if(!IS_KEEPING)
        return

    try
    {
        database = await open()
        return await wait(database.transaction('parts').objectStore('parts').get(nameOf(order)))
    }
    catch {}
}

/** Copies the data before it returns, saving them happens later */
export function keep(order, data)
{
    if(!database)
        return Promise.resolve()

    try
    {
        const transaction = database.transaction('parts', 'readwrite')
        const store = transaction.objectStore('parts')

        // Older versions are of no use any more
        const names = store.getAllKeys()
        names.onsuccess = () => names.result.filter(name => !name.startsWith(`${VERSION} `)).forEach(name => store.delete(name))
        store.put(data, nameOf(order))

        return new Promise((resolve) =>
        {
            transaction.oncomplete = resolve
            transaction.onerror = resolve
            transaction.onabort = resolve
        })
    }
    catch
    {
        return Promise.resolve()
    }
}
