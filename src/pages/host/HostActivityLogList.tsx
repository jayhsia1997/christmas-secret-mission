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
  missionsAssigned: "host.activityLog.kinds.missionsAssigned",
  missionsConfirmed: "host.activityLog.kinds.missionsConfirmed",
  missionsConfirmRevoked: "host.activityLog.kinds.missionsConfirmRevoked",
  missionReassigned: "host.activityLog.kinds.missionReassigned",
  inProgressStarted: "host.activityLog.kinds.inProgressStarted",
  submissionCreated: "host.activityLog.kinds.submissionCreated",
  submissionApproved: "host.activityLog.kinds.submissionApproved",
  submissionRejected: "host.activityLog.kinds.submissionRejected",
  accusationUpheld: "host.activityLog.kinds.accusationUpheld",
  accusationDismissed: "host.activityLog.kinds.accusationDismissed",
  scoreAdjusted: "host.activityLog.kinds.scoreAdjusted",
  gamePaused: "host.activityLog.kinds.gamePaused",
  gameResumed: "host.activityLog.kinds.gameResumed",
  inProgressEnded: "host.activityLog.kinds.inProgressEnded",
  gameArchived: "host.activityLog.kinds.gameArchived",
  gameCancelled: "host.activityLog.kinds.gameCancelled",
};

const KIND_STYLE: Record<ActivityLogKind, { icon: string; tone: string }> = {
  playerJoined: { icon: "person_add", tone: "bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]" },
  playerKicked: { icon: "block", tone: "bg-[var(--error-container)] text-[var(--on-error-container)]" },
  playerAccessReissued: { icon: "replay", tone: "bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]" },
  playerSeatClaimed: { icon: "person_add", tone: "bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]" },
  missionsAssigned: { icon: "assignment", tone: "bg-[var(--primary-container)] text-[var(--on-primary-container)]" },
  missionsConfirmed: { icon: "task_alt", tone: "bg-[var(--primary-container)] text-[var(--on-primary-container)]" },
  missionsConfirmRevoked: {
    icon: "undo",
    tone: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  },
  missionReassigned: {
    icon: "swap_horiz",
    tone: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  },
  inProgressStarted: { icon: "play_arrow", tone: "bg-[var(--primary-container)] text-[var(--on-primary-container)]" },
  submissionCreated: {
    icon: "assignment",
    tone: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  },
  submissionApproved: { icon: "task_alt", tone: "bg-[var(--primary-container)] text-[var(--on-primary-container)]" },
  submissionRejected: { icon: "block", tone: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]" },
  accusationUpheld: { icon: "policy", tone: "bg-[var(--primary-container)] text-[var(--on-primary-container)]" },
  accusationDismissed: { icon: "policy", tone: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]" },
  scoreAdjusted: { icon: "leaderboard", tone: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]" },
  gamePaused: { icon: "pause_circle", tone: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]" },
  gameResumed: { icon: "play_arrow", tone: "bg-[var(--primary-container)] text-[var(--on-primary-container)]" },
  inProgressEnded: { icon: "celebration", tone: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]" },
  gameArchived: { icon: "inventory_2", tone: "bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]" },
  gameCancelled: { icon: "cancel", tone: "bg-[var(--error-container)] text-[var(--on-error-container)]" },
};

export function HostActivityLogList({ entries, playersById }: Props) {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t("host.activityLog.sectionAria")}
      className="flex flex-col gap-4 rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="player-entry__section-title flex items-center gap-1.5">
            <Icon name="history" className="text-[18px] text-[var(--primary)]" />
            <span>{t("host.activityLog.title", { count: entries.length })}</span>
          </h2>
          <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">{t("host.activityLog.hint")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--surface-container-low)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--on-surface-variant)]">
          {t("host.activityLog.hostOnlyBadge")}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--outline-variant)] bg-[var(--surface)] px-4 py-8 text-center">
          <p className="player-entry__text text-sm text-[var(--on-surface-variant)]">{t("host.activityLog.empty")}</p>
        </div>
      ) : (
        <ul className="m-0 flex max-h-[26rem] list-none flex-col overflow-y-auto p-0">
          {entries.map((entry, index) => {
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
            const style = KIND_STYLE[entry.kind];
            const isLast = index === entries.length - 1;

            return (
              <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-8 bottom-0 left-4 w-px bg-[var(--outline-variant)]/70"
                  />
                ) : null}
                <span
                  className={`relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${style.tone}`}
                >
                  <Icon name={style.icon} className="text-[16px]" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="player-entry__text min-w-0 text-sm leading-snug text-[var(--on-surface)]">
                        {entry.kind === "inProgressStarted" &&
                        entry.unconfirmedNicknames &&
                        entry.unconfirmedNicknames.length > 0
                          ? t("host.activityLog.kinds.inProgressStartedUnconfirmed", {
                              names: entry.unconfirmedNicknames.join(", "),
                            })
                          : t(KIND_KEYS[entry.kind], {
                              name: playerName,
                              accuser: accuserName,
                              accused: accusedName,
                              score: scoreLabel,
                            })}
                      </p>
                      {isAccusation ? (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isUpheld
                              ? "bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                              : "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]"
                          }`}
                        >
                          {isUpheld ? t("host.activityLog.autoUpheldBadge") : t("host.activityLog.autoDismissedBadge")}
                        </span>
                      ) : null}
                    </div>
                    <time
                      className="shrink-0 font-[family-name:var(--font-mono)] text-xs text-[var(--on-surface-variant)] tabular-nums"
                      dateTime={new Date(entry.atMs).toISOString()}
                    >
                      {formatTime(entry.atMs)}
                    </time>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
