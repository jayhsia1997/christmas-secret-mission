import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { Game, GameMission, Player } from "../../domain/game/types";
import {
  MAX_MISSION_REASSIGNS_PER_PLAYER,
  remainingMissionReassigns,
  unconfirmedPlayers,
} from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";
import { entryCard, entryLabelSm, entryPrimaryButton } from "../player/entryStyles";

type Props = {
  game: Game;
  players: Player[];
  missions: GameMission[];
  busy?: boolean;
  onSignOut?: () => void;
  onOpenHistory?: () => void;
  onRequestCancel?: () => void;
  onReissue: (playerId: string) => Promise<void>;
  onReassign: (playerId: string, missionId: string) => Promise<void>;
  onStartInProgress: () => Promise<void>;
};

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

export function HostMissionCheckPanel({
  game,
  players,
  missions,
  busy,
  onSignOut,
  onOpenHistory,
  onRequestCancel,
  onReissue,
  onReassign,
  onStartInProgress,
}: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const playersHeadingId = useId();
  const holdersHeadingId = useId();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmStart, setConfirmStart] = useState(false);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const unconfirmed = useMemo(() => unconfirmedPlayers(players), [players]);

  const orderedMissions = useMemo(
    () =>
      [...missions].sort((a, b) => {
        const holderA = playersById.get(a.holderPlayerId)?.nickname ?? a.holderPlayerId;
        const holderB = playersById.get(b.holderPlayerId)?.nickname ?? b.holderPlayerId;
        const byHolder = holderA.localeCompare(holderB);
        if (byHolder !== 0) {
          return byHolder;
        }
        return DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty);
      }),
    [missions, playersById]
  );

  async function runStart() {
    setActionError(null);
    setConfirmStart(false);
    await onStartInProgress();
  }

  function onStartClick() {
    setActionError(null);
    if (unconfirmed.length > 0 && !confirmStart) {
      setConfirmStart(true);
      return;
    }
    void runStart().catch((error: unknown) => {
      setActionError(error instanceof Error ? error.message : String(error));
    });
  }

  return (
    <section className="flex flex-col gap-5 pb-36">
      <header className="host-phase-status">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={`${entryLabelSm} text-[var(--on-primary)]/85`}>{t("host.missionCheck.phaseEyebrow")}</span>
          <h1 className="player-entry__headline text-[var(--on-primary)]">{t("host.missionCheck.heading")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
            {t("host.missionCheck.badge")}
          </span>
          {onOpenHistory ? (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={t("host.history.openButton")}
              className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
            >
              <Icon name="history" className="text-[16px]" />
              <span className="hidden sm:inline">{t("host.history.openButton")}</span>
            </button>
          ) : null}
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={t("host.auth.signOut")}
              className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
            >
              <Icon name="logout" className="text-[16px]" />
              <span className="hidden sm:inline">{t("host.auth.signOut")}</span>
            </button>
          ) : null}
        </div>
      </header>

      <p className="player-entry__intro">{t("host.missionCheck.intro")}</p>
      <p className="text-xs text-[var(--on-surface-variant)]">
        {t("host.missionCheck.gameCode", { code: game.gameCode })}
      </p>

      <section className="flex flex-col gap-2">
        <h2 id={playersHeadingId} className="player-entry__section-title">
          {t("host.missionCheck.playersTitle", { count: players.length })}
        </h2>
        <ul aria-labelledby={playersHeadingId} className="m-0 flex list-none flex-col gap-3 p-0">
          {players.map((player) => (
            <li key={player.id} className={`${entryCard} gap-3`}>
              <div className="flex items-center gap-3">
                <PresetAvatar avatarId={player.avatarId} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-[var(--on-surface)]">{player.nickname}</p>
                  <p className="text-xs text-[var(--on-surface-variant)]">
                    {player.uid === null ? t("host.lobby.reissueOpen") : t("host.lobby.bound")}
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      player.missionsConfirmed ? "text-[var(--primary)]" : "text-[var(--on-surface-variant)]"
                    }`}
                  >
                    {player.missionsConfirmed ? t("host.missionCheck.confirmed") : t("host.missionCheck.notConfirmed")}
                  </p>
                  <p className="text-xs text-[var(--on-surface-variant)]">
                    {t("host.missionCheck.reassignBudget", {
                      remaining: remainingMissionReassigns(player),
                      max: MAX_MISSION_REASSIGNS_PER_PLAYER,
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy || player.uid === null}
                onClick={() => {
                  setActionError(null);
                  void onReissue(player.id).catch((error: unknown) => {
                    setActionError(error instanceof Error ? error.message : String(error));
                  });
                }}
                className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-sm text-[var(--on-surface)] disabled:opacity-50"
              >
                {t("host.lobby.reissue")}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 id={holdersHeadingId} className="player-entry__section-title">
          {t("host.missionCheck.holdersTitle", { count: missions.length })}
        </h2>
        <p className="text-xs text-[var(--on-surface-variant)]">{t("host.missionCheck.holdersHint")}</p>
        {orderedMissions.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4 text-sm text-[var(--on-surface-variant)]">
            {t("host.missionCheck.holdersLoading")}
          </p>
        ) : (
          <ul aria-labelledby={holdersHeadingId} className="m-0 flex list-none flex-col gap-2 p-0">
            {orderedMissions.map((mission) => {
              const holder = playersById.get(mission.holderPlayerId);
              const remaining = holder ? remainingMissionReassigns(holder) : 0;
              return (
                <li
                  key={mission.id}
                  className="flex flex-col gap-1.5 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--primary)]">
                      {holder?.nickname ?? t("host.missionCheck.holderMissing")}
                    </span>
                    <span className="font-[family-name:var(--font-mono)] text-xs tabular-nums text-[var(--on-surface-variant)]">
                      {t(`host.play.difficulty.${mission.difficulty}`)} · {mission.points}
                    </span>
                  </div>
                  <p className="leading-relaxed text-[var(--on-surface)]">{missionDescription(mission, locale)}</p>
                  <button
                    type="button"
                    disabled={busy || !holder || remaining === 0}
                    aria-label={t("host.missionCheck.reassignAria", {
                      name: holder?.nickname ?? t("host.missionCheck.holderMissing"),
                      difficulty: t(`host.play.difficulty.${mission.difficulty}`),
                    })}
                    onClick={() => {
                      setActionError(null);
                      void onReassign(mission.holderPlayerId, mission.id).catch((error: unknown) => {
                        setActionError(error instanceof Error ? error.message : String(error));
                      });
                    }}
                    className="self-start rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] disabled:opacity-50"
                  >
                    {t("host.missionCheck.reassign")}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {actionError ? (
        <div
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-[14px] leading-[20px] text-[var(--on-error-container)]"
          role="alert"
        >
          <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
          <span>{actionError}</span>
        </div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-md flex-col gap-2 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {confirmStart && unconfirmed.length > 0 ? (
          <div
            role="alert"
            className="flex flex-col gap-2.5 rounded-md border border-[var(--warning)]/50 bg-[var(--secondary-container)] p-3 text-[var(--on-secondary-container)]"
          >
            <div className="flex items-start gap-2">
              <Icon name="warning" className="mt-0.5 shrink-0 text-[18px]" />
              <p className="text-sm font-medium text-[var(--on-secondary-container)]">
                {t("host.missionCheck.unconfirmedWarning", {
                  names: unconfirmed.map((player) => player.nickname).join(", "),
                  count: unconfirmed.length,
                })}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void runStart().catch((error: unknown) => {
                    setActionError(error instanceof Error ? error.message : String(error));
                  });
                }}
                className="flex-1 rounded border-0 bg-[var(--tertiary)] px-3 py-2 text-xs font-semibold text-[var(--on-tertiary)] disabled:opacity-60"
              >
                {busy ? t("host.missionCheck.starting") : t("host.missionCheck.startAnyway")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmStart(false)}
                className="flex-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs font-semibold text-[var(--on-surface)] disabled:opacity-60"
              >
                {t("host.missionCheck.startCancel")}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={busy} onClick={onStartClick} className={entryPrimaryButton}>
            {busy ? (
              <Icon name="progress_activity" className="icon-spin text-[16px]" />
            ) : (
              <Icon name="play_arrow" className="text-[16px]" />
            )}
            <span>{busy ? t("host.missionCheck.starting") : t("host.missionCheck.start")}</span>
          </button>
        )}
        {onRequestCancel && !(confirmStart && unconfirmed.length > 0) ? (
          <button
            type="button"
            disabled={busy}
            onClick={onRequestCancel}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--error)]/40 bg-[var(--surface-container-lowest)] px-4 py-2 text-[14px] leading-[18px] font-semibold text-[var(--error)] transition-colors duration-100 hover:bg-[var(--error-container)]/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="cancel" className="text-[16px]" />
            <span>{t("host.cancelGame")}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
