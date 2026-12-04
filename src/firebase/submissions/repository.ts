import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  where,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { applySubmissionCommand } from "../../domain/game/applySubmissionCommand";
import type { Game, GameMission, Player, Submission } from "../../domain/game/types";
import { appendActivityLogAction } from "../activityLog/repository";
import { fromGameDocument, type GameDocument } from "../games/mapGame";
import { fromCatalogAndPlayerMission, type CatalogDocument, type PlayerMissionDocument } from "../missions/mapMission";
import { fromPlayerDocument, type PlayerDocument } from "../players/mapPlayer";
import { fromSubmissionDocument, toSubmissionDocument, type SubmissionDocument } from "./mapSubmission";

function gameRef(db: Firestore, gameId: string) {
  return doc(db, "games", gameId);
}

function playerRef(db: Firestore, gameId: string, playerId: string) {
  return doc(db, "games", gameId, "players", playerId);
}

function submissionsCollection(db: Firestore, gameId: string) {
  return collection(db, "games", gameId, "submissions");
}

function submissionRef(db: Firestore, gameId: string, submissionId: string) {
  return doc(db, "games", gameId, "submissions", submissionId);
}

function catalogRef(db: Firestore, gameId: string, missionId: string) {
  return doc(db, "games", gameId, "catalog", missionId);
}

function playerMissionRef(db: Firestore, gameId: string, playerId: string, missionId: string) {
  return doc(db, "games", gameId, "playerMissions", playerId, "items", missionId);
}

export async function listSubmissions(db: Firestore, gameId: string): Promise<Submission[]> {
  const snapshot = await getDocs(submissionsCollection(db, gameId));
  return snapshot.docs.map((item) => fromSubmissionDocument(item.id, item.data() as SubmissionDocument));
}

export function subscribeSubmissions(
  db: Firestore,
  gameId: string,
  onSubmissions: (submissions: Submission[]) => void,
  playerUid?: string
): Unsubscribe {
  const source = playerUid
    ? query(submissionsCollection(db, gameId), where("uid", "==", playerUid))
    : submissionsCollection(db, gameId);

  return onSnapshot(source, (snapshot) => {
    onSubmissions(snapshot.docs.map((item) => fromSubmissionDocument(item.id, item.data() as SubmissionDocument)));
  });
}

export function submissionSlotId(playerId: string, missionId: string): string {
  return `${playerId}__${missionId}`;
}

export async function createPlayerSubmission(
  db: Firestore,
  game: Game,
  input: {
    player: Player;
    mission: GameMission;
  }
): Promise<Submission> {
  const submissionId = submissionSlotId(input.player.id, input.mission.id);
  const uid = input.player.uid?.trim();
  if (!uid) {
    throw new Error("Player seat is not bound to a device");
  }

  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const playerSnap = await tx.get(playerRef(db, game.id, input.player.id));
    if (!playerSnap.exists()) {
      throw new Error("Player does not exist");
    }
    const livePlayer = fromPlayerDocument(playerSnap.id, playerSnap.data() as PlayerDocument);
    const catalogSnap = await tx.get(catalogRef(db, game.id, input.mission.id));
    const holderSnap = await tx.get(playerMissionRef(db, game.id, input.player.id, input.mission.id));
    if (!catalogSnap.exists() || !holderSnap.exists()) {
      throw new Error("Mission does not exist");
    }
    const liveMission = fromCatalogAndPlayerMission(
      input.mission.id,
      input.player.id,
      catalogSnap.data() as CatalogDocument,
      holderSnap.data() as PlayerMissionDocument
    );
    const existingSnap = await tx.get(submissionRef(db, game.id, submissionId));
    const knownSubmissions = existingSnap.exists()
      ? [fromSubmissionDocument(existingSnap.id, existingSnap.data() as SubmissionDocument)]
      : [];

    const result = applySubmissionCommand(
      {
        game: liveGame,
        players: [livePlayer],
        missions: [liveMission],
        submissions: knownSubmissions,
      },
      {
        type: "CreateSubmission",
        submissionId,
        playerId: input.player.id,
        missionId: input.mission.id,
      }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const created = result.submissions.find((submission) => submission.id === submissionId);
    if (!created) {
      throw new Error("Created Submission missing");
    }

    tx.set(submissionRef(db, game.id, created.id), toSubmissionDocument(created, uid));
    tx.update(catalogRef(db, game.id, created.missionId), { closed: true });
    appendActivityLogAction(tx, db, game.id, {
      type: "CreateSubmission",
      submissionId: created.id,
      playerId: created.playerId,
      missionId: created.missionId,
    });
    return created;
  });
}

export async function approveHostSubmission(
  db: Firestore,
  game: Game,
  submissionId: string
): Promise<{ submissions: Submission[]; players: Player[] }> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const submissionSnap = await tx.get(submissionRef(db, game.id, submissionId));
    if (!submissionSnap.exists()) {
      throw new Error("Submission does not exist");
    }
    const existing = fromSubmissionDocument(submissionSnap.id, submissionSnap.data() as SubmissionDocument);
    const playerSnap = await tx.get(playerRef(db, game.id, existing.playerId));
    if (!playerSnap.exists()) {
      throw new Error("Player does not exist");
    }
    const livePlayer = fromPlayerDocument(playerSnap.id, playerSnap.data() as PlayerDocument);
    const catalogSnap = await tx.get(catalogRef(db, game.id, existing.missionId));
    const holderSnap = await tx.get(playerMissionRef(db, game.id, existing.playerId, existing.missionId));
    if (!catalogSnap.exists() || !holderSnap.exists()) {
      throw new Error("Mission does not exist");
    }
    const liveMission = fromCatalogAndPlayerMission(
      existing.missionId,
      existing.playerId,
      catalogSnap.data() as CatalogDocument,
      holderSnap.data() as PlayerMissionDocument
    );

    const result = applySubmissionCommand(
      {
        game: liveGame,
        players: [livePlayer],
        missions: [liveMission],
        submissions: [existing],
      },
      { type: "ApproveSubmission", submissionId }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const approved = result.submissions.find((submission) => submission.id === submissionId);
    const scored = result.players.find((player) => player.id === existing.playerId);
    if (!approved || !scored) {
      throw new Error("Approved Submission missing");
    }

    tx.update(submissionRef(db, game.id, submissionId), {
      status: approved.status,
    });
    tx.update(playerRef(db, game.id, scored.id), { score: scored.score });
    // Catalog was closed when the pending Submission was created; keep it closed.
    appendActivityLogAction(tx, db, game.id, {
      type: "ApproveSubmission",
      submissionId: approved.id,
      playerId: approved.playerId,
      missionId: approved.missionId,
      scoreDelta: liveMission.points,
    });
    return { submissions: result.submissions, players: result.players };
  });
}

export async function rejectHostSubmission(
  db: Firestore,
  game: Game,
  submissionId: string
): Promise<{ submissions: Submission[]; players: Player[] }> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const submissionSnap = await tx.get(submissionRef(db, game.id, submissionId));
    if (!submissionSnap.exists()) {
      throw new Error("Submission does not exist");
    }
    const existing = fromSubmissionDocument(submissionSnap.id, submissionSnap.data() as SubmissionDocument);
    const playerSnap = await tx.get(playerRef(db, game.id, existing.playerId));
    if (!playerSnap.exists()) {
      throw new Error("Player does not exist");
    }
    const livePlayer = fromPlayerDocument(playerSnap.id, playerSnap.data() as PlayerDocument);
    const catalogSnap = await tx.get(catalogRef(db, game.id, existing.missionId));
    const holderSnap = await tx.get(playerMissionRef(db, game.id, existing.playerId, existing.missionId));
    if (!catalogSnap.exists() || !holderSnap.exists()) {
      throw new Error("Mission does not exist");
    }
    const liveMission = fromCatalogAndPlayerMission(
      existing.missionId,
      existing.playerId,
      catalogSnap.data() as CatalogDocument,
      holderSnap.data() as PlayerMissionDocument
    );

    const result = applySubmissionCommand(
      {
        game: liveGame,
        players: [livePlayer],
        missions: [liveMission],
        submissions: [existing],
      },
      { type: "RejectSubmission", submissionId }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const rejected = result.submissions.find((submission) => submission.id === submissionId);
    if (!rejected) {
      throw new Error("Rejected Submission missing");
    }

    tx.update(submissionRef(db, game.id, submissionId), {
      status: rejected.status,
    });
    if (!liveMission.voided) {
      tx.update(catalogRef(db, game.id, existing.missionId), { closed: false });
    }
    appendActivityLogAction(tx, db, game.id, {
      type: "RejectSubmission",
      submissionId: rejected.id,
      playerId: rejected.playerId,
      missionId: rejected.missionId,
    });
    return { submissions: result.submissions, players: result.players };
  });
}
