import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { applicationDefault, cert, getApps, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { parseMissionBankCsv } from '../src/domain/missionBank/parseMissionBankCsv'
import { toMissionBankDocument } from '../src/firebase/missionBank/mapMissionBank'

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing required env var: ${name}`)
  }
  return value
}

function initAdminApp(): App {
  if (getApps().length > 0) {
    return getApps()[0]!
  }

  const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
  if (serviceAccountPath) {
    return initializeApp({
      credential: cert(JSON.parse(readFileSync(serviceAccountPath, 'utf8')) as object),
      projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT,
    })
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT,
  })
}

async function main() {
  const databaseId = requiredEnv('FIRESTORE_DATABASE_ID')
  const csvPath = resolve(
    process.cwd(),
    process.env.MISSION_BANK_CSV ?? 'docs/secret_mission_christmas.csv',
  )
  const csvText = readFileSync(csvPath, 'utf8')
  const entries = parseMissionBankCsv(csvText)

  const app = initAdminApp()
  const db = getFirestore(app, databaseId)

  let batch = db.batch()
  let ops = 0
  let written = 0

  for (const entry of entries) {
    const ref = db.collection('missionBank').doc(entry.id)
    batch.set(ref, toMissionBankDocument(entry), { merge: true })
    ops += 1
    written += 1

    if (ops >= 400) {
      await batch.commit()
      batch = db.batch()
      ops = 0
    }
  }

  if (ops > 0) {
    await batch.commit()
  }

  console.log(
    `Imported ${written} Mission Bank entries into database "${databaseId}" from ${csvPath}`,
  )
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
