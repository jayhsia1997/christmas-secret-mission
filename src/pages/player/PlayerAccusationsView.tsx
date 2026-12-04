import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { Accusation, AccusationStatus, Game, Player } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { AccusationConfirmDialog } from "./AccusationConfirmDialog";
import { DIFFICULTY_ORDER } from "./PlayerMissionCard";
import { entryCard, entryLabelSm } from "./entryStyles";

function accusationStatusPresentation(
  status: AccusationStatus,
  successPoints: number,
  failurePoints: number,
  t: TFunction
) {
  switch (status) {
    case "upheld":
      return {
        bannerClass: "border-[var(--primary)]/40 bg-[var(--primary-container)] text-[var(--on-primary-container)]",
        badgeClass: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
        icon: "task_alt",
        deltaText: t("player.play.accuseDeltaSuccess", { points: successPoints }),
        title: t("player.play.accuseOutcome.upheldTitle", { success: successPoints }),
        detailKey: "player.play.accuseOutcome.upheldDetail",
      };
    case "dismissed":
      return {
        bannerClass: "border-[var(--error)]/40 bg-[var(--error-container)] text-[var(--on-error-container)]",
        badgeClass: "bg-[var(--error-container)] text-[var(--on-error-container)]",
        icon: "error",
        deltaText: t("player.play.accuseDeltaFailure", { points: failurePoints }),
        title: t("player.play.accuseOutcome.dismissedTitle", { failure: failurePoints }),
        detailKey: "player.play.accuseOutcome.dismissedDetail",
      };
    case "pending":
      return {
        bannerClass:
          "border-[var(--outline-variant)] bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
        badgeClass: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
        icon: "hourglass_top",
        deltaText: "…",
        title: t("player.play.accusation.pending"),
        detailKey: null,
      };
  }
}

type Props = {
  game: Game;
  catalog: CatalogMission[];
  accusations: Accusation[];
  players: Player[];
  selfId: string;
  locale: AppLocale;
  busy: boolean;
  accusing: boolean;
  onAccuse: (accused: Player, mission: CatalogMission) => Promise<Accusation | null>;
};

export function PlayerAccusationsView({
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
  const searchId = useId();
  const historyHeadingId = useId();

  const [accusedId, setAccusedId] = useState("");
  const [missionId, setMissionId] = useState("");
  const [missionQuery, setMissionQuery] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastResult, setLastResult] = useState<Accusation | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);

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

  const openCatalog = useMemo(() => orderedCatalog.filter((mission) => !mission.closed), [orderedCatalog]);

  const targets = useMemo(
    () => players.filter((player) => player.id !== selfId).sort((a, b) => a.nickname.localeCompare(b.nickname)),
    [players, selfId]
  );

  const ownAccusations = useMemo(
    () =>
      accusations
        .filter((accusation) => accusation.accuserPlayerId === selfId)
        .sort((a, b) => b.id.localeCompare(a.id)),
    [accusations, selfId]
  );

  const filteredCatalog = useMemo(() => {
    const needle = missionQuery.trim().toLowerCase();
    if (!needle) {
      return openCatalog;
    }
    return openCatalog.filter((mission) => missionDescription(mission, locale).toLowerCase().includes(needle));
  }, [openCatalog, missionQuery, locale]);

  const remaining = accusationLimit - ownAccusations.length;
  const canAccuse = !paused && remaining > 0 && targets.length > 0;
  const selectedTarget = useMemo(() => targets.find((player) => player.id === accusedId) ?? null, [targets, accusedId]);
  const selectedMission = useMemo(
    () => filteredCatalog.find((mission) => mission.id === missionId) ?? null,
    [filteredCatalog, missionId]
  );

  const dialogVisible = confirmOpen && selectedTarget !== null && selectedMission !== null && remaining > 0;

  useEffect(() => {
    if (!dialogVisible && restoreFocusRef.current) {
      restoreFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [dialogVisible]);

  function handleOpenConfirm() {
    if (!canAccuse || !selectedTarget || !selectedMission || busy) {
      return;
    }
    setConfirmOpen(true);
  }

  function handleCancelConfirm() {
    if (accusing) {
      return;
    }
    restoreFocusRef.current = true;
    setConfirmOpen(false);
  }

  async function handleConfirmAccusation() {
    if (!selectedTarget || !selectedMission || paused || remaining <= 0 || busy) {
      return;
    }
    setLastResult(null);
    const created = await onAccuse(selectedTarget, selectedMission);
    if (!created) {
      restoreFocusRef.current = true;
      setConfirmOpen(false);
      return;
    }
    setConfirmOpen(false);
    setLastResult(created);
    setAccusedId("");
    setMissionId("");
    setMissionQuery("");
  }

  const lastResultTarget = lastResult
    ? (players.find((player) => player.id === lastResult.accusedPlayerId)?.nickname ?? lastResult.accusedPlayerId)
    : null;
  const lastResultMission = lastResult
    ? (orderedCatalog.find((mission) => mission.id === lastResult.missionId) ?? null)
    : null;
  const lastResultPresentation = lastResult
    ? accusationStatusPresentation(lastResult.status, accusationSuccessPoints, accusationFailurePoints, t)
    : null;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--tertiary-container)] p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-[20px] leading-[26px] font-bold tracking-[-0.1px] text-[var(--on-tertiary-container)]">
            {t("player.play.accuseTitle")}
          </h1>
          <p className={`m-0 ${entryLabelSm} text-[var(--on-tertiary-container)]`}>
            {t("player.play.accuseRewardsSummary", {
              success: accusationSuccessPoints,
              failure: accusationFailurePoints,
            })}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className="font-[family-name:var(--font-mono)] text-[22px] leading-[28px] font-semibold tracking-[1px] text-[var(--tertiary)] tabular-nums">
            {t("player.play.accuseRemainingCount", {
              remaining: Math.max(remaining, 0),
              max: accusationLimit,
            })}
          </span>
          <span className={`${entryLabelSm} text-[var(--on-tertiary-container)]`}>
            {t("player.play.accuseRemainingLabel")}
          </span>
        </div>
      </section>

      {lastResult && lastResultTarget && lastResultPresentation ? (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-[var(--radius-md)] border p-3.5 ${lastResultPresentation.bannerClass}`}
        >
          <Icon name={lastResultPresentation.icon} className="mt-0.5 shrink-0 text-[20px]" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 text-[14px] leading-[20px] font-semibold">{lastResultPresentation.title}</p>
            {lastResultPresentation.detailKey ? (
              <p className="m-0 text-[13px] leading-[19px]">
                {t(lastResultPresentation.detailKey, { name: lastResultTarget })}
              </p>
            ) : null}
            {lastResultMission ? (
              <p className="m-0 mt-0.5 text-[12px] leading-[18px] break-words opacity-90">
                {missionDescription(lastResultMission, locale)}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {targets.length === 0 ? (
        <div className={entryCard}>
          <p className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
            {t("player.play.accuseNoTargets")}
          </p>
        </div>
      ) : remaining <= 0 ? (
        <div className={entryCard}>
          <p className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
            {t("player.play.accuseLimitReached")}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" disabled={busy || !canAccuse}>
            <legend className="mb-2 text-[16px] leading-[22px] font-semibold text-[var(--on-surface)]">
              {t("player.play.accuseStepTarget")}
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {targets.map((player) => {
                const selected = accusedId === player.id;
                return (
                  <button
                    key={player.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAccusedId(player.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-[var(--radius-md)] border p-3 text-center select-none [-webkit-tap-highlight-color:transparent] transition-colors duration-100 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? "border-[var(--tertiary)] bg-[var(--tertiary-container)]/35 ring-1 ring-inset ring-[var(--tertiary)]"
                        : "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] hover:bg-[var(--surface-container-low)]"
                    }`}
                  >
                    <PresetAvatar avatarId={player.avatarId} size="md" />
                    <span className={`w-full truncate ${entryLabelSm} text-[var(--on-surface)]`}>
                      {player.nickname}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset
            className="m-0 flex flex-col gap-2 border-0 p-0"
            disabled={busy || !canAccuse || openCatalog.length === 0}
          >
            <legend className="mb-2 text-[16px] leading-[22px] font-semibold text-[var(--on-surface)]">
              {t("player.play.accuseStepMission")}
            </legend>
            <div className="relative">
              <label htmlFor={searchId} className="sr-only">
                {t("player.play.accuseMissionSearchLabel")}
              </label>
              <Icon
                name="search"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[18px] text-[var(--outline)]"
              />
              <input
                id={searchId}
                type="search"
                value={missionQuery}
                onChange={(event) => setMissionQuery(event.target.value)}
                placeholder={t("player.play.accuseMissionSearch")}
                className="w-full rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] py-2.5 pr-3 pl-9 text-[14px] text-[var(--on-surface)] outline-none placeholder:text-[var(--outline)] focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] disabled:opacity-60"
              />
            </div>

            {catalog.length === 0 ? (
              <p className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
                {t("player.play.catalogLoading")}
              </p>
            ) : filteredCatalog.length === 0 ? (
              <p className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
                {t("player.play.accuseMissionEmpty")}
              </p>
            ) : (
              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto p-0.5">
                {filteredCatalog.map((mission) => {
                  const selected = missionId === mission.id;
                  return (
                    <label
                      key={mission.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border p-3 select-none [-webkit-tap-highlight-color:transparent] transition-colors duration-100 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-[var(--primary)] ${
                        selected
                          ? "border-[var(--tertiary)] bg-[var(--tertiary-container)]/35 ring-1 ring-inset ring-[var(--tertiary)]"
                          : "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] hover:bg-[var(--surface-container-low)]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="suspected-mission"
                        value={mission.id}
                        checked={selected}
                        onChange={() => setMissionId(mission.id)}
                        className="mt-1 shrink-0 accent-[var(--tertiary)] [-webkit-tap-highlight-color:transparent] focus:outline-none"
                      />
                      <span className="min-w-0 text-[14px] leading-[21px] break-words text-[var(--on-surface)]">
                        {missionDescription(mission, locale)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          <button
            ref={triggerRef}
            type="button"
            disabled={busy || !canAccuse || !selectedTarget || !selectedMission}
            onClick={handleOpenConfirm}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius)] border-0 bg-[var(--tertiary)] px-4 py-3 text-[14px] leading-[18px] font-semibold tracking-[0.1px] text-[var(--on-tertiary)] transition-opacity duration-100 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Icon
              name={accusing ? "progress_activity" : "gavel"}
              className={accusing ? "icon-spin text-[18px]" : "text-[18px]"}
            />
            {accusing
              ? t("player.play.accusing")
              : selectedTarget
                ? t("player.play.accuseTargetAction", { name: selectedTarget.nickname })
                : t("player.play.accuseReview")}
          </button>
        </div>
      )}

      <section aria-labelledby={historyHeadingId} className="flex flex-col gap-2">
        <h2 id={historyHeadingId} className="m-0 text-[16px] leading-[22px] font-semibold text-[var(--on-surface)]">
          {t("player.play.accuseHistoryTitle")}
        </h2>
        {ownAccusations.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3.5">
            <p className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
              {t("player.play.accuseHistoryEmpty")}
            </p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {ownAccusations.map((accusation) => {
              const accused = players.find((player) => player.id === accusation.accusedPlayerId);
              const catalogMission = orderedCatalog.find((mission) => mission.id === accusation.missionId);
              const { badgeClass, deltaText } = accusationStatusPresentation(
                accusation.status,
                accusationSuccessPoints,
                accusationFailurePoints,
                t
              );

              return (
                <li
                  key={accusation.id}
                  className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3.5"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-[14px] leading-[18px] font-semibold text-[var(--on-surface)]">
                      {t("player.play.accuseHistoryTarget", {
                        name: accused?.nickname ?? accusation.accusedPlayerId,
                      })}
                    </span>
                    <span className="text-[12px] leading-[18px] break-words text-[var(--on-surface-variant)]">
                      {catalogMission ? missionDescription(catalogMission, locale) : accusation.missionId}
                    </span>
                    <span className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
                      {t(`player.play.accusation.${accusation.status}`)}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-[var(--radius-sm)] px-2 py-1 font-[family-name:var(--font-mono)] text-[13px] leading-[18px] font-medium tabular-nums ${badgeClass}`}
                  >
                    {deltaText}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {dialogVisible ? (
        <AccusationConfirmDialog
          game={game}
          target={selectedTarget}
          mission={selectedMission}
          remaining={remaining}
          locale={locale}
          busy={busy}
          accusing={accusing}
          onCancel={handleCancelConfirm}
          onConfirm={() => void handleConfirmAccusation()}
        />
      ) : null}
    </div>
  );
}
