import assert from 'node:assert/strict'
import test from 'node:test'
import countries from '../../sources/data/countries.js'
import { getNetwork } from '../src/network.js'
import * as rules from '../src/rules.js'

const timings = [ 0, 5000, 10000, 15000, 20000, 25000, 30000, 35000, 40000 ]

test('keeps normal whispers', () =>
{
    for(const text of [ 'Hello from Delhi!', 'नमस्ते दोस्त', 'nice car :)', 'Scunthorpe says hi', 'こんにちは', 'v2.0 looks great', 'Ça marche très bien' ])
        assert.equal(rules.cleanMessage(text), text.normalize('NFC'))
})

test('tidies whispers', () =>
{
    assert.equal(rules.cleanMessage('  a \n\t b  '), 'a b')
    assert.equal(rules.cleanMessage('x'.repeat(50)).length, 30)
    assert.equal(rules.cleanMessage('hi\u202e\u200b\u0000 there 🚗'), 'hi there')
    assert.equal(rules.cleanMessage('a' + '\u0321'.repeat(20)), 'a' + '\u0321'.repeat(3))
})

test('refuses whispers that are empty, rude or an advert', () =>
{
    for(const text of [ '', '   ', '...', '🚗', null, 12, {}, 'fuck this', 'f u c k', 'c.h.u.t.i.y.a', 'sh1t', 'bhenchod', 'Madarchod!', 'https://a.b', 'www.spam', 'buy at spam.com', 'me@mail.com', 'call 98765 43210' ])
        assert.equal(rules.cleanMessage(text), null, String(text))
})

test('knows every flag of the game', () =>
{
    for(const [ , , code ] of countries)
        assert.equal(rules.cleanCountry(code), code)

    for(const code of [ 'IN', '"><img', '../x', null, 5 ])
        assert.equal(rules.cleanCountry(code), '')
})

test('checks positions, amounts, tags and owners', () =>
{
    assert.deepEqual(rules.cleanPosition({ x: 1, y: 2, z: -3, more: 1 }), { x: 1, y: 2, z: -3 })
    assert.equal(rules.cleanPosition({ x: 1, y: NaN, z: 0 }), null)
    assert.equal(rules.cleanPosition({ x: 1e9, y: 0, z: 0 }), null)
    assert.equal(rules.cleanPosition({ x: 1, y: 0 }), null)

    assert.equal(rules.cleanAmount(3), 3)
    assert.equal(rules.cleanAmount(1e9), 20)
    assert.equal(rules.cleanAmount(-3), null)
    assert.equal(rules.cleanAmount(1.5), null)

    assert.equal(rules.cleanTag('SHV'), 'SHV')
    for(const tag of [ 'shv', 'AB', 'ABCD', '<b>', 'FUK', 'ASS', null ])
        assert.equal(rules.cleanTag(tag), null, String(tag))

    assert.equal(rules.cleanOwner('5b0860cd-653f-4973-9dfd-0a25ef5ead2e'), '5b0860cd-653f-4973-9dfd-0a25ef5ead2e')
    assert.equal(rules.cleanOwner('me'), null)
})

test('takes a lap only when its checkpoint times agree', () =>
{
    assert.equal(rules.cleanLap(40000, timings), 40000)
    assert.equal(rules.cleanLap(39000, timings), null) // Does not end there
    assert.equal(rules.cleanLap(5000, timings.map((value) => value / 8)), null) // Too fast
    assert.equal(rules.cleanLap(40000, timings.slice(1)), null) // A checkpoint is missing
    assert.equal(rules.cleanLap(40000, timings.with(3, 9000)), null) // Goes back in time
    assert.equal(rules.cleanLap(40000, undefined), null)
    assert.equal(rules.cleanLap('40000', timings), null)
})

test('sees one IPv6 home as one visitor', () =>
{
    assert.equal(getNetwork('203.0.113.7'), '203.0.113.7')
    assert.equal(getNetwork('::ffff:203.0.113.7'), '::ffff:203.0.113.7')
    assert.equal(getNetwork('2001:db8::1'), getNetwork('2001:db8:0:0:aa:bb:cc:dd'))
    assert.notEqual(getNetwork('2001:db8:0:1::1'), getNetwork('2001:db8:0:2::1'))
})
