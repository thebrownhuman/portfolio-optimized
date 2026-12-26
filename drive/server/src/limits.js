/**
 * Token buckets, one for each key. A key can spend `capacity` at once and gets `perMinute` back.
 */
export class Limits
{
    constructor(capacity, perMinute)
    {
        this.capacity = capacity
        this.perMs = perMinute / 60_000
        this.buckets = new Map()
    }

    take(key, now)
    {
        const bucket = this.buckets.get(key) ?? { left: this.capacity, at: now }
        const left = Math.min(this.capacity, bucket.left + (now - bucket.at) * this.perMs)
        const isAllowed = left >= 1

        this.buckets.set(key, { left: isAllowed ? left - 1 : left, at: now })

        return isAllowed
    }

    // Forget everyone whose bucket is full again
    clean(now)
    {
        for(const [ key, { left, at } ] of this.buckets)
        {
            if(left + (now - at) * this.perMs >= this.capacity)
                this.buckets.delete(key)
        }
    }
}
