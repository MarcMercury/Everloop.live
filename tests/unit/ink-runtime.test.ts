import { describe, expect, it } from 'vitest'
import { compileInk, moodFromTags, stepInk } from '@/lib/quests/ink-runtime'
import { INK_STARTER } from '@/lib/quests/ink-starter'

const SCRIPT = `VAR trust = 0
The bell tolls. # mood:mysterious
* [Follow the sound]
    You descend.
    ~ trust += 1
    -> keeper
* [Wait] You wait. -> END

== keeper ==
{trust > 0: The keeper knows you.}
+ [Leave] -> END`

function compiled(src = SCRIPT): string {
  const r = compileInk(src)
  if (!r.ok || !r.json) throw new Error(r.errors.join('\n'))
  return r.json
}

describe('compileInk', () => {
  it('compiles the starter template shipped to DMs', () => {
    const r = compileInk(INK_STARTER)
    expect(r.errors).toEqual([])
    expect(r.ok).toBe(true)
  })

  it('reports author errors with line numbers instead of throwing', () => {
    const r = compileInk('Hello\n{oops')
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toMatch(/line 2/)
  })

  it('rejects oversized scripts', () => {
    expect(compileInk('x'.repeat(100_001)).ok).toBe(false)
  })
})

describe('stepInk', () => {
  it('starts at the top and stops at the first choice point with tags', () => {
    const s = stepInk(compiled())
    expect(s.lines).toEqual([{ text: 'The bell tolls.', tags: ['mood:mysterious'] }])
    expect(s.choices.map((c) => c.text)).toEqual(['Follow the sound', 'Wait'])
    expect(s.ended).toBe(false)
  })

  it('resumes from saved state, applies the choice, and keeps variables', () => {
    const json = compiled()
    const first = stepInk(json)
    const second = stepInk(json, { state: first.state, choiceIndex: 0 })
    expect(second.lines.map((l) => l.text)).toEqual(['You descend.', 'The keeper knows you.'])
    expect(second.choices.map((c) => c.text)).toEqual(['Leave'])
    const end = stepInk(json, { state: second.state, choiceIndex: 0 })
    expect(end.ended).toBe(true)
  })

  it('rejects choices that are not on offer', () => {
    const json = compiled()
    const first = stepInk(json)
    expect(() => stepInk(json, { state: first.state, choiceIndex: 5 })).toThrow(RangeError)
  })

  it('aborts runaway loops instead of hanging', () => {
    expect(() => stepInk(compiled('-> loop\n== loop ==\nAgain.\n-> loop'))).toThrow(/infinite loop/)
  })
})

describe('moodFromTags', () => {
  it('uses the last mood tag in a step', () => {
    expect(moodFromTags([{ text: 'a', tags: ['mood:calm'] }, { text: 'b', tags: ['speaker:x', 'mood: Tense'] }])).toBe('tense')
    expect(moodFromTags([{ text: 'a', tags: [] }])).toBeNull()
  })
})
