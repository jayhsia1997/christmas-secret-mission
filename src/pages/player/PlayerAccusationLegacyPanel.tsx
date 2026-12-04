import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import type { Accusation, Game, Player } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { DIFFICULTY_ORDER, difficultyTone } from "./PlayerMissionCard";

type Props = {
  game: Game;
  catalog: CatalogMission[];
  accusations: Accusation[];
  players: Player[];
  selfId: string;
  locale: AppLocale;
  busy: boolean;
  accusing: boolean;
  onAccuse: (accused: Player, mission: CatalogMission) => Promise<boolean>;
};

/** Existing functional Accusation + Mission Catalog panel retained until #41 redesigns Accusations. */
export function PlayerAccusationLegacyPanel({
  game,
  catalog,
  accusations,
  players,
  selfId,
  locale,
  busy,
  accusing,
  onAccuse,
}: Props) {
  const { paused, accusationSuccessPoints, accusationFailurePoints, accusationLimit } = game;
  const { t } = useTranslation();
  const [accusedId, setAccusedId] = useState("");
  const [missionId, setMissionId] = useState("");
  const [missionQuery, setMissionQuery] = useState("");

  const orderedCatalog = useMemo(
    () =>
      [...catalog].sort((a, b) => {
        const byDifficulty = DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty);
        if (byDifficulty !== 0) {
          return byDifficulty;
        }
        return a.id.localeCompare(b.id);
      }),
    [catalog]
  );

  const targets = useMemo(
    () => players.filter((player) => player.id !== selfId).sort((a, b) => a.nickname.localeCompare(b.nickname)),
    [players, selfId]
  );

  const ownAccusations = useMemo(
    () =>
      accusations
        .filter((accusation) => accusation.accuserPlayerId === selfId)
        .sort((a, b) => a.id.localeCompare(b.id)),
    [accusations, selfId]
  );

  const filteredCatalog = useMemo(() => {
    const needle = missionQuery.trim().toLowerCase();
    if (!needle) {
      return orderedCatalog;
    }
    return orderedCatalog.filter((mission) => missionDescription(mission, locale).toLowerCase().includes(needle));
  }, [orderedCatalog, missionQuery, locale]);

  const remaining = accusationLimit - ownAccusations.length;
  const canAccuse = !paused && remaining > 0 && targets.length > 0;

  async function handleAccuse() {
    const accused = targets.find((player) => player.id === accusedId);
    const catalogMission = orderedCatalog.find((mission) => mission.id === missionId);
    if (!accused || !catalogMission) {
      return;
    }
    const ok = await onAccuse(accused, catalogMission);
    if (ok) {
      setAccusedId("");
      setMissionId("");
      setMissionQuery("");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-[var(--tertiary)]/30 bg-[var(--surface-container-lowest)] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="player-entry__headline">{t("player.play.accuseTitle")}</h1>
            <p className="mt-1 text-xs text-[var(--on-surface-variant)]">
              {t("player.play.accuseHint", {
                remaining: Math.max(remaining, 0),
                max: accusationLimit,
                success: accusationSuccessPoints,
                failure: accusationFailurePoints,
              })}
            </p>
          </div>
          <span className="shrink-0 rounded-sm bg-[var(--tertiary-container)] px-2 py-1 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-tertiary-container)] tabular-nums">
            {t("player.play.accuseRemaining", {
              remaining: Math.max(remaining, 0),
              max: accusationLimit,
            })}
          </span>
        </div>
        {targets.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("player.play.accuseNoTargets")}</p>
        ) : remaining <= 0 ? (
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("player.play.accuseLimitReached")}</p>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2" disabled={busy || !canAccuse}>
              <legend className="text-sm font-semibold text-[var(--on-surface)]">
                {t("player.play.accuseTarget")}
              </legend>
              <div className="flex flex-col gap-2">
                {targets.map((player) => {
                  const selected = accusedId === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAccusedId(player.id)}
                      className={`flex items-center gap-2 rounded border px-3 py-2 text-left text-sm disabled:opacity-60 ${
                        selected
                          ? "border-[var(--tertiary)] bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]"
                          : "border-[var(--outline-variant)] bg-[var(--surface)] text-[var(--on-surface-variant)]"
                      }`}
                    >
                      <AvatarBadge avatarId={player.avatarId} size="sm" />
                      <span className="truncate">{player.nickname}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2" disabled={busy || !canAccuse || orderedCatalog.length === 0}>
              <legend className="text-sm font-semibold text-[var(--on-surface)]">
                {t("player.play.accuseMission")}
              </legend>
              <input
                type="search"
                value={missionQuery}
                onChange={(event) => setMissionQuery(event.target.value)}
                placeholder={t("player.play.accuseMissionSearch")}
                className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-sm text-[var(--on-surface)] placeholder:text-[var(--outline)] outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] disabled:opacity-60"
              />
              <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                {filteredCatalog.length === 0 ? (
                  <p className="text-sm text-[var(--on-surface-variant)]">{t("player.play.accuseMissionEmpty")}</p>
                ) : (
                  filteredCatalog.map((mission) => {
                    const selected = missionId === mission.id;
                    return (
                      <button
                        key={mission.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMissionId(mission.id)}
                        className={`rounded border px-3 py-2 text-left text-sm leading-relaxed disabled:opacity-60 ${
                          selected
                            ? "border-[var(--tertiary)] bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]"
                            : "border-[var(--outline-variant)] bg-[var(--surface)] text-[var(--on-surface-variant)]"
                        }`}
                      >
                        {missionDescription(mission, locale)}
                      </button>
                    );
                  })
                )}
              </div>
            </fieldset>
            <button
              type="button"
              disabled={busy || !canAccuse || !accusedId || !missionId}
              onClick={() => void handleAccuse()}
              className="w-full rounded bg-[var(--tertiary)] px-3 py-2 text-sm font-semibold text-[var(--on-tertiary)] disabled:opacity-60"
            >
              {accusing ? t("player.play.accusing") : t("player.play.accuse")}
            </button>
          </div>
        )}
        {ownAccusations.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-2">
            {ownAccusations.map((accusation) => {
              const accused = players.find((player) => player.id === accusation.accusedPlayerId);
              const catalogMission = orderedCatalog.find((mission) => mission.id === accusation.missionId);
              return (
                <li
                  key={accusation.id}
                  className="rounded border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--on-surface)]"
                >
                  <p className="font-medium">{accused?.nickname ?? accusation.accusedPlayerId}</p>
                  <p className="mt-1 text-xs text-[var(--on-surface-variant)]">
                    {catalogMission ? missionDescription(catalogMission, locale) : accusation.missionId}
                  </p>
                  <p className="mt-1 text-xs text-[var(--on-surface-variant)]">
                    {t(`player.play.accusation.${accusation.status}`, {
                      success: accusationSuccessPoints,
                      failure: accusationFailurePoints,
                    })}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
        <p className="text-sm font-semibold text-[var(--on-surface)]">{t("player.play.catalogTitle")}</p>
        <p className="mt-1 text-xs text-[var(--on-surface-variant)]">{t("player.play.catalogHint")}</p>
        {orderedCatalog.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("player.play.catalogLoading")}</p>
        ) : (
          <ul className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto">
            {orderedCatalog.map((mission) => (
              <li
                key={mission.id}
                className="rounded border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--on-surface)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-sm px-2 py-0.5 text-xs font-semibold ${difficultyTone(mission.difficulty)}`}
                  >
                    {t(`player.play.difficulty.${mission.difficulty}`)}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs text-[var(--secondary)] tabular-nums">
                    {mission.points}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed">{missionDescription(mission, locale)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
