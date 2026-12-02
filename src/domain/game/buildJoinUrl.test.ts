import { describe, expect, it } from 'vitest'
import { buildJoinUrl } from './gameCode'

describe('buildJoinUrl', () => {
  it('joins origin and Game Code into a Player join link', () => {
    expect(buildJoinUrl('https://party.example', 'AB12CD')).toBe(
      'https://party.example/player?code=AB12CD',
    )
  })

  it('strips a trailing slash from the origin', () => {
    expect(buildJoinUrl('https://party.example/', 'ZZ99YY')).toBe(
      'https://party.example/player?code=ZZ99YY',
    )
  })
})
