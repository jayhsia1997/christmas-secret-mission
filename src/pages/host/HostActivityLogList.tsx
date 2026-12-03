import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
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
    <section
      aria-label={t("host.activityLog.sectionAria")}
      className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="player-entry__section-title flex items-center gap-1.5">
            <Icon name="history" className="text-[18px] text-[var(--primary)]" />
            <span>{t("host.activityLog.title", { count: entries.length })}</span>
          </h2>
          <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">{t("host.activityLog.hint")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--surface-container-low)] px-2 py-0.5 text-[11px] font-semibold text-[var(--on-surface-variant)]">
          {t("host.activityLog.hostOnlyBadge")}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--outline-variant)] bg-[var(--surface)] px-4 py-6 text-center">
          <p className="player-entry__text text-sm text-[var(--on-surface-variant)]">{t("host.activityLog.empty")}</p>
        </div>
      ) : (
        <ul className="m-0 flex max-h-[34rem] list-none flex-col gap-2 overflow-y-auto p-0">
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
            const isUpheld = entry.kind === "accusationUpheld";
            const isDismissed = entry.kind === "accusationDismissed";
            const isAccusation = isUpheld || isDismissed;

            const cardClass = isUpheld
              ? "border-[var(--primary)]/35 bg-[var(--primary-container)]/35"
              : isDismissed
                ? "border-[var(--tertiary)]/35 bg-[var(--tertiary-container)]/35"
                : "border-[var(--outline-variant)] bg-[var(--surface)]";

            return (
              <li
                key={entry.id}
                className={`rounded-md border px-3 py-2.5 text-sm text-[var(--on-surface)] ${cardClass}`}
              >
                {isAccusation ? (
                  <div className="mb-1 flex items-center gap-1.5">
                    <Icon
                      name="policy"
                      className={`text-[15px] ${isUpheld ? "text-[var(--primary)]" : "text-[var(--tertiary)]"}`}
                    />
                    <span
                      className={`rounded-sm px-1.5 py-0.5 text-[11px] font-semibold ${
                        isUpheld
                          ? "bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                          : "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]"
                      }`}
                    >
                      {isUpheld ? t("host.activityLog.autoUpheldBadge") : t("host.activityLog.autoDismissedBadge")}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-start justify-between gap-3">
                  <p className="player-entry__text min-w-0 text-sm leading-snug text-[var(--on-surface)]">
                    {t(KIND_KEYS[entry.kind], {
                      name: playerName,
                      accuser: accuserName,
                      accused: accusedName,
                      score: scoreLabel,
                    })}
                  </p>
                  <time
                    className="shrink-0 font-[family-name:var(--font-mono)] text-xs text-[var(--on-surface-variant)] tabular-nums"
                    dateTime={new Date(entry.atMs).toISOString()}
                  >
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
