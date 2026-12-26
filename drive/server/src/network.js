/**
 * The part of an address that stands for one visitor. A home or phone gets a whole IPv6 /64, so the rest is dropped.
 */
export const getNetwork = (address) =>
{
    if(!address.includes(':') || address.includes('.'))
        return address

    const [ start, end ] = address.toLowerCase().split('::').map((part) => part ? part.split(':') : [])
    const zeros = end ? Array(Math.max(0, 8 - start.length - end.length)).fill('0') : []

    return [ ...start, ...zeros, ...(end ?? []) ].slice(0, 4).join(':')
}
