import { collection, getDocs, type Firestore } from 'firebase/firestore'
import type { MissionBankEntry } from '../../domain/game/types'
import {
  fromMissionBankDocument,
  type MissionBankDocument,
} from './mapMissionBank'

export async function listMissionBank(db: Firestore): Promise<MissionBankEntry[]> {
  const snapshot = await getDocs(collection(db, 'missionBank'))
  return snapshot.docs.map((item) =>
    fromMissionBankDocument(item.id, item.data() as MissionBankDocument),
  )
}
