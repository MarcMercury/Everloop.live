import { describe, expect, test } from 'vitest'
import { autoplay } from '@/lib/missions/autoplay'
import { REGION_ORDER } from '@/lib/missions/content'
import { validateContent } from '@/lib/missions/validate'

describe('mission content', () => {
  test('passes static validation', () => {
    expect(validateContent()).toEqual([])
  })

  for (const region of REGION_ORDER) {
    test(`${region}: every playable arc can be finished`, () => {
      for (const seed of ['alpha', 'beta', 'gamma']) {
        const result = autoplay(region, seed)
        expect(result.problem ?? 'ok', `${region}/${seed}\n${result.log.slice(-12).join('\n')}`).toBe('ok')
        expect(result.ok).toBe(true)
      }
    })
  }
})
