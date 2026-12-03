import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import type { Accusation, GameMission, Player, Submission } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";

type Props = {
  missions: GameMission[];
  catalog: CatalogMission[];
  submissions: Submission[];
  accusations: Accusation[];
  players: Player[];
  selfId: string;
  paused: boolean;
  busy: boolean;
  onSubmit: (mission: GameMission) => Promise<void>;
  onAccuse: (accused: Player, mission: CatalogMission) => Promise<void>;
  score: number;
  accusationSuccessPoints: number;
  accusationFailurePoints: number;
  accusationLimit: number;
};

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

function latestSubmissionForMission(submissions: Submission[], missionId: string): Submission | undefined {
  const matches = submissions.filter((submission) => submission.missionId === missionId);
  if (matches.length === 0) {
    return undefined;
  }
  return [...matches].sort((a, b) => a.id.localeCompare(b.id)).at(-1);
}

export function PlayerMissionsView({
  missions,
  catalog,
  submissions,
  accusations,
  players,
  selfId,
  paused,
  busy,
  onSubmit,
  onAccuse,
  score,
  accusationSuccessPoints,
  accusationFailurePoints,
  accusationLimit,
}: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const [accusedId, setAccusedId] = useState("");
  const [missionId, setMissionId] = useState("");
  const [missionQuery, setMissionQuery] = useState("");

  const orderedMissions = useMemo(
    () => [...missions].sort((a, b) => DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)),
    [missions]
  );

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
    return orderedCatalog.filter((mission) => {
      const text = missionDescription(mission, locale).toLowerCase();
      return text.includes(needle);
    });
  }, [orderedCatalog, missionQuery, locale]);

  const remaining = accusationLimit - ownAccusations.length;
  const canAccuse = !paused && remaining > 0 && targets.length > 0;

  async function handleAccuse() {
    const accused = targets.find((player) => player.id === accusedId);
    const catalogMission = orderedCatalog.find((mission) => mission.id === missionId);
    if (!accused || !catalogMission) {
      return;
    }
    await onAccuse(accused, catalogMission);
    setAccusedId("");
    setMissionId("");
    setMissionQuery("");
  }

  return (
    <section className="flex max-w-md flex-col gap-5">
      <div>
        <p className="text-sm text-[var(--muted)]">{t("player.play.intro")}</p>
        <p className="mt-2 text-sm font-semibold text-[var(--ink)]">{t("player.play.scoreLabel", { score })}</p>
        {paused ? <p className="mt-2 text-sm text-amber-200">{t("player.play.paused")}</p> : null}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">{t("player.play.missionsTitle")}</p>
        {orderedMissions.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t("player.play.missionsLoading")}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {orderedMissions.map((mission) => {
              const submission = latestSubmissionForMission(submissions, mission.id);
              const canSubmit = !paused && !mission.voided && (!submission || submission.status === "rejected");

              return (
                <li key={mission.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                  <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
                    {t(`player.play.difficulty.${mission.difficulty}`)} · {mission.points}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                    {missionDescription(mission, locale)}
                  </p>
                  {mission.voided ? <p className="mt-2 text-xs text-red-300">{t("player.play.voided")}</p> : null}
                  {submission ? (
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      {t(`player.play.submission.${submission.status}`)}
                    </p>
                  ) : null}
                  {canSubmit ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSubmit(mission)}
                      className="mt-3 w-full rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
                    >
                      {busy ? t("player.play.submitting") : t("player.play.submit")}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">{t("player.play.accuseTitle")}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {t("player.play.accuseHint", {
            remaining: Math.max(remaining, 0),
            max: accusationLimit,
            success: accusationSuccessPoints,
            failure: accusationFailurePoints,
          })}
        </p>
        {targets.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t("player.play.accuseNoTargets")}</p>
        ) : remaining <= 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t("player.play.accuseLimitReached")}</p>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2" disabled={busy || !canAccuse}>
              <legend className="text-sm text-[var(--ink)]">{t("player.play.accuseTarget")}</legend>
              <div className="flex flex-col gap-2">
                {targets.map((player) => {
                  const selected = accusedId === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAccusedId(player.id)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-60 ${
                        selected
                          ? "border-[var(--focus)] bg-[var(--bg)] text-[var(--ink)]"
                          : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]"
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
              <legend className="text-sm text-[var(--ink)]">{t("player.play.accuseMission")}</legend>
              <input
                type="search"
                value={missionQuery}
                onChange={(event) => setMissionQuery(event.target.value)}
                placeholder={t("player.play.accuseMissionSearch")}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] disabled:opacity-60"
              />
              <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                {filteredCatalog.length === 0 ? (
                  <p className="text-sm text-[var(--muted)]">{t("player.play.accuseMissionEmpty")}</p>
                ) : (
                  filteredCatalog.map((mission) => {
                    const selected = missionId === mission.id;
                    return (
                      <button
                        key={mission.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMissionId(mission.id)}
                        className={`rounded-lg border px-3 py-2 text-left text-sm leading-relaxed disabled:opacity-60 ${
                          selected
                            ? "border-[var(--focus)] bg-[var(--bg)] text-[var(--ink)]"
                            : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]"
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
              className="w-full rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
            >
              {busy ? t("player.play.accusing") : t("player.play.accuse")}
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
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)]"
                >
                  <p className="font-medium">{accused?.nickname ?? accusation.accusedPlayerId}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {catalogMission ? missionDescription(catalogMission, locale) : accusation.missionId}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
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

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">{t("player.play.catalogTitle")}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">{t("player.play.catalogHint")}</p>
        {orderedCatalog.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t("player.play.catalogLoading")}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {orderedCatalog.map((mission) => (
              <li
                key={mission.id}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                <span className="text-xs text-[var(--muted)]">{t(`player.play.difficulty.${mission.difficulty}`)}</span>
                <p className="mt-1 leading-relaxed">{missionDescription(mission, locale)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
