/** Best results, kept in this browser. Without storage they last as long as the page does */
const KEY = 'records'
let memory = {}

function read()
{
    try
    {
        return { ...memory, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    }
    catch
    {
        return memory
    }
}

export const getRecord = (name) => read()[name] ?? null

export function setRecord(name, value)
{
    memory = { ...read(), [name]: value }

    try
    {
        localStorage.setItem(KEY, JSON.stringify(memory))
    }
    catch
    {
        // Private windows may not allow it
    }
}
