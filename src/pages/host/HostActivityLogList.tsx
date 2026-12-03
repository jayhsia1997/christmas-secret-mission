import { useTranslation } from "react-i18next";
import type { ActivityLogEntry, ActivityLogKind } from "../../domain/game/types";

type Props = {
  entries: ActivityLogEntry[];
  playersById: Map<string, { nickname: string }>;
};

function nicknameFor(
  playersById: Map<string, { nickname: string }>,
  playerId: string | undefined,
  fallbackNickname?: string
): string {
  if (fallbackNickname) {
    return fallbackNickname;
  }
  if (!playerId) {
    return "—";
  }
  return playersById.get(playerId)?.nickname ?? playerId;
}

function formatTime(atMs: number): string {
  return new Date(atMs).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const KIND_KEYS: Record<ActivityLogKind, string> = {
  playerJoined: "host.activityLog.kinds.playerJoined",
  playerKicked: "host.activityLog.kinds.playerKicked",
  playerAccessReissued: "host.activityLog.kinds.playerAccessReissued",
  playerSeatClaimed: "host.activityLog.kinds.playerSeatClaimed",
  submissionCreated: "host.activityLog.kinds.submissionCreated",
  submissionApproved: "host.activityLog.kinds.submissionApproved",
  submissionRejected: "host.activityLog.kinds.submissionRejected",
  accusationUpheld: "host.activityLog.kinds.accusationUpheld",
  accusationDismissed: "host.activityLog.kinds.accusationDismissed",
  scoreAdjusted: "host.activityLog.kinds.scoreAdjusted",
  gamePaused: "host.activityLog.kinds.gamePaused",
  gameResumed: "host.activityLog.kinds.gameResumed",
  inProgressEnded: "host.activityLog.kinds.inProgressEnded",
};

export function HostActivityLogList({ entries, playersById }: Props) {
  const { t } = useTranslation();

  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
      <p className="text-sm font-semibold text-[var(--ink)]">
        {t("host.activityLog.title", { count: entries.length })}
      </p>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--muted)]">{t("host.activityLog.empty")}</p>
      ) : (
        <ul className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto">
          {entries.map((entry) => {
            const playerName = nicknameFor(playersById, entry.playerId, entry.nickname);
            const accuserName = nicknameFor(playersById, entry.accuserPlayerId);
            const accusedName = nicknameFor(playersById, entry.accusedPlayerId);
            const scoreLabel =
              entry.scoreDelta === undefined
                ? ""
                : entry.scoreDelta > 0
                  ? `+${entry.scoreDelta}`
                  : String(entry.scoreDelta);

            return (
              <li
                key={entry.id}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 leading-snug">
                    {t(KIND_KEYS[entry.kind], {
                      name: playerName,
                      accuser: accuserName,
                      accused: accusedName,
                      score: scoreLabel,
                    })}
                  </p>
                  <time className="shrink-0 text-xs text-[var(--muted)]" dateTime={new Date(entry.atMs).toISOString()}>
                    {formatTime(entry.atMs)}
                  </time>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
