// Run with node --test test/reactions.mjs. No browser or built assets needed.
import test from 'node:test'
import assert from 'node:assert/strict'
import {cast, modes} from '../src/data.js'
import {makeCoach} from '../src/reactions.js'
import {validPartner} from '../shared/round.js'

const poses = new Set([
  'angry', 'cheer', 'inspect', 'laugh', 'palm', 'panic', 'pout', 'proud',
  'rage', 'rally', 'salute', 'shy', 'slap', 'smug', 'think', 'wave', 'wince','fluff','brag','mask','lucky'
])
const soundFor = {palm:'facepalm', slap:'angry'}
const hit = (streak = 1, extra = {}) => ({event:'hit', streak, age:.6, ...extra})
const bull = streak => hit(streak, {bull:true})
const miss = (failed = 1) => ({event:'miss', failed})
const timeout = (failed = 1) => ({event:'timeout', failed})
const start = {event:'start'}

test('Yuzu escalates on the third mistake, including expirations', () => {
  const yuzu = makeCoach(0)
  for (const sequence of [
    [miss(), timeout(2), miss(3)],
    [timeout(), miss(2), {event:'slap', failed:3}],
    [miss(), miss(2), timeout(3)]
  ]) {
    const reactions = sequence.map(yuzu)
    assert.deepEqual(reactions.map(r => r.pose), ['palm', 'angry', 'slap'])
    assert.deepEqual(reactions.map(r => r.sound), ['facepalm', 'angry', 'angry'])
  }
})

test('Nami panics on a second bullseye and collects herself after a break', () => {
  const pair = makeCoach(1)
  assert.equal(pair(bull(1)).pose, 'shy')
  assert.equal(pair(bull(2)).pose, 'panic')
  for (const interruption of [start, miss(), timeout(), hit(2)]) {
    const nami = makeCoach(1)
    nami(bull(1))
    nami(interruption)
    assert.ok(['shy', 'proud'].includes(nami(bull(1)).pose))
  }
})

test('Nami salutes, dusts the lens after a timeout and boasts on a streak', () => {
  const nami = makeCoach(1)
  assert.equal(cast[1].intro,'fluff')
  assert.equal(nami(start).pose,'salute')
  assert.equal(nami(timeout()).pose,'fluff')
  assert.equal(nami(hit(3)).pose,'brag')
})

test('Momo counts the streak, mourns a break and cheers the recovery', () => {
  const momo = makeCoach(2)
  momo(hit(1))
  momo(hit(2))
  assert.match(momo(hit(3, {stats:{combo:3}})).text, /3 in a row/)
  assert.equal(momo(miss()).pose, 'panic')
  assert.equal(momo(hit(1, {comeback:true, failed:1})).pose, 'cheer')
})

test('Sora reserves full marks for center hits, even on a comeback', () => {
  const sora = makeCoach(3)
  assert.equal(sora(hit()).pose, 'inspect')
  sora(miss())
  assert.equal(sora({...bull(1), comeback:true, failed:1}).text, cast[3].hit[1])
  assert.equal(sora(bull(2)).pose, 'shy')
})

test('Rei supports the targets, including in the results screen', () => {
  const rei = makeCoach(4)
  assert.equal(rei(miss()).pose, 'laugh')
  assert.equal(rei(hit(1, {comeback:true})).pose, 'panic')
  assert.equal(rei({event:'win'}).pose, 'pout')
  assert.equal(rei({event:'lose'}).pose, 'laugh')
})

test('Mika grants a wish on a bullseye and hides on the third miss', () => {
  const mika = makeCoach(5)
  assert.equal(cast[5].intro, 'mask')
  assert.equal(makeCoach(5)({event:'tease'}).pose,'lucky')
  assert.equal(mika(start).pose,'lucky')
  assert.equal(mika(bull(1)).pose,'lucky')
  assert.deepEqual([miss(),timeout(2),miss(3)].map(mika).map(r=>r.pose), ['inspect','pout','mask'])
  assert.equal(mika(hit(1,{comeback:true})).pose,'lucky')
})

test('ranked play accepts exactly the roster IDs', () => {
  for (const id of cast.keys()) assert.ok(validPartner(id))
  for (const invalid of [-1,5.1,'5',null,cast.length]) assert.equal(validPartner(invalid),false)
})

test('the same run produces six distinct gesture sequences', () => {
  assert.equal(cast.length, 6)
  const run = [start, hit(), bull(2), bull(3), miss(), timeout(2), miss(3)]
  const signatures = cast.map((_, id) => run.map(makeCoach(id)).map(r => r.pose).join('/'))
  assert.equal(new Set(signatures).size, cast.length)
})

for (const [id, partner] of cast.entries()) {
  test(partner.name + ' always supplies a varied, complete reaction', () => {
    const coach = makeCoach(id)
    const lines = new Set(), seen = new Set()
    let previous
    for (const mode of modes.keys()) {
      for (let round = 0; round < 8; round++) {
        const events = [
          ...Array(5).fill({event:'tease'}), start,
          hit(), hit(2), hit(3, {stats:{combo:3}}), miss(), timeout(2), miss(3),
          hit(1, {comeback:true, failed:3}), bull(2), bull(3), bull(4), bull(5),
          timeout(), hit(1, {age:.12}), miss(), miss(2), timeout(3),
          ...Array(6).fill(hit(1, {age:.12})), {event:round % 2 ? 'win' : 'lose'}
        ]
        for (const cue of events) {
          const {pose, text, sound, intensity} = coach({...cue, mode})
          assert.ok(poses.has(pose), 'Unknown pose ' + pose)
          assert.equal(sound, soundFor[pose] ?? pose)
          assert.ok(Number.isFinite(intensity) && intensity > 0 && intensity <= 1)
          assert.equal(typeof text, 'string')
          assert.ok(text.trim().length > 0)
          assert.doesNotMatch(text, /undefined|null|NaN/)
          assert.notEqual(text, previous, 'Repeated line for ' + cue.event)
          if (id !== 0) assert.notEqual(pose, 'slap')
          if (id !== 1) assert.ok(pose !== 'fluff' && pose !== 'brag')
          if (id !== 5) assert.ok(pose !== 'mask' && pose !== 'lucky')
          previous = text
          lines.add(text)
          seen.add(pose)
        }
      }
    }
    assert.ok(lines.size >= 24, 'Expected a varied set of lines')
    assert.ok(seen.size >= 7, 'Expected more than happy and disappointed')
  })
}
