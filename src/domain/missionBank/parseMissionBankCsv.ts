import type { Difficulty, MissionBankEntry } from '../game/types'

const LEVEL_TO_DIFFICULTY: Record<string, Difficulty> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!
    if (ch === '"') {
      const next = line[i + 1]
      if (inQuotes && next === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === ',' && !inQuotes) {
      cells.push(current)
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current)
  return cells
}

export function parseMissionBankCsv(csvText: string): MissionBankEntry[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)

  if (lines.length === 0) {
    throw new Error('Mission Bank CSV is empty')
  }

  const header = splitCsvLine(lines[0]!).map((cell) => cell.trim())
  const expected = ['id', 'level', 'points', 'description_en', 'description_zh']
  if (expected.some((name, index) => header[index] !== name)) {
    throw new Error(
      `Mission Bank CSV header must be ${expected.join(',')}`,
    )
  }

  const entries: MissionBankEntry[] = []
  for (let rowIndex = 1; rowIndex < lines.length; rowIndex += 1) {
    const cells = splitCsvLine(lines[rowIndex]!)
    const id = cells[0]?.trim() ?? ''
    const level = cells[1]?.trim().toLowerCase() ?? ''
    const pointsRaw = cells[2]?.trim() ?? ''
    const descriptionEn = cells[3]?.trim() ?? ''
    const descriptionZh = cells[4]?.trim() ?? ''

    if (!id) {
      throw new Error(`Mission Bank CSV row ${rowIndex + 1}: id is required`)
    }

    const difficulty = LEVEL_TO_DIFFICULTY[level]
    if (!difficulty) {
      throw new Error(
        `Mission Bank CSV row ${rowIndex + 1}: unknown Difficulty "${cells[1] ?? ''}"`,
      )
    }

    const points = Number(pointsRaw)
    if (!Number.isInteger(points) || points <= 0) {
      throw new Error(
        `Mission Bank CSV row ${rowIndex + 1}: points must be a positive integer`,
      )
    }

    if (!descriptionEn || !descriptionZh) {
      throw new Error(
        `Mission Bank CSV row ${rowIndex + 1}: descriptions are required`,
      )
    }

    entries.push({
      id,
      difficulty,
      points,
      descriptionEn,
      descriptionZh,
    })
  }

  return entries
}
