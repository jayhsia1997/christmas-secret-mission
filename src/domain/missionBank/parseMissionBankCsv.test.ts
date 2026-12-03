import { describe, expect, it } from 'vitest'
import { parseMissionBankCsv } from './parseMissionBankCsv'

const sample = `id,level,points,description_en,description_zh
E01,easy,10,Get a drink.,拿飲料。
M01,medium,20,Tell a story.,說故事。
H01,hard,30,Lead a toast.,帶乾杯。
`

describe('parseMissionBankCsv', () => {
  it('maps CSV rows into Mission Bank entries with Difficulty casing', () => {
    expect(parseMissionBankCsv(sample)).toEqual([
      {
        id: 'E01',
        difficulty: 'Easy',
        points: 10,
        descriptionEn: 'Get a drink.',
        descriptionZh: '拿飲料。',
      },
      {
        id: 'M01',
        difficulty: 'Medium',
        points: 20,
        descriptionEn: 'Tell a story.',
        descriptionZh: '說故事。',
      },
      {
        id: 'H01',
        difficulty: 'Hard',
        points: 30,
        descriptionEn: 'Lead a toast.',
        descriptionZh: '帶乾杯。',
      },
    ])
  })

  it('rejects rows with unknown Difficulty or non-numeric points', () => {
    expect(() =>
      parseMissionBankCsv(
        `id,level,points,description_en,description_zh\nE01,legendary,10,A,B\n`,
      ),
    ).toThrow(/Difficulty/i)

    expect(() =>
      parseMissionBankCsv(
        `id,level,points,description_en,description_zh\nE01,easy,ten,A,B\n`,
      ),
    ).toThrow(/points/i)
  })
})
