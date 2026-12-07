import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import type { Prize } from "../../domain/game/types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
  MAX_ACCUSATION_LIMIT,
} from "../../domain/game/types";
import { entryCard, entryHint, entryInput, entryLabel, entryLabelSm, entryPrimaryButton } from "../player/entryStyles";

type PrizeDraft = {
  name: string;
  description: string;
};

export type AccusationRewardsDraft = {
  successPoints: number;
  failurePoints: number;
  accusationLimit: number;
};

type Props = {
  initialPrizes: Prize[];
  initialAccusationRewards: AccusationRewardsDraft;
  busy: boolean;
  onSignOut?: () => void;
  onOpenHistory?: () => void;
  onRequestCancel?: () => void;
  onSaveAndOpenLobby: (prizes: Prize[], accusationRewards: AccusationRewardsDraft) => Promise<void>;
};

function toDrafts(prizes: Prize[]): [PrizeDraft, PrizeDraft, PrizeDraft] {
  const byRank = new Map(prizes.map((prize) => [prize.rank, prize]));
  return [1, 2, 3].map((rank) => {
    const prize = byRank.get(rank as 1 | 2 | 3);
    return {
      name: prize?.name ?? "",
      description: prize?.description ?? "",
    };
  }) as [PrizeDraft, PrizeDraft, PrizeDraft];
}

function Stepper({
  value,
  onChange,
  min,
  max,
  format,
  valueClassName,
  decreaseLabel,
  increaseLabel,
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  format: (value: number) => string;
  valueClassName: string;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={decreaseLabel}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-8 w-8 items-center justify-center rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] font-[family-name:var(--font-mono)] text-sm leading-none disabled:opacity-40"
      >
        −
      </button>
      <span className={`w-14 text-center font-[family-name:var(--font-mono)] text-sm tabular-nums ${valueClassName}`}>
        {format(value)}
      </span>
      <button
        type="button"
        aria-label={increaseLabel}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-8 w-8 items-center justify-center rounded border-0 bg-[var(--primary-container)] font-[family-name:var(--font-mono)] text-sm leading-none text-[var(--on-primary-container)] disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

export function HostSetupForm({
  initialPrizes,
  initialAccusationRewards,
  busy,
  onSignOut,
  onOpenHistory,
  onRequestCancel,
  onSaveAndOpenLobby,
}: Props) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState(() => toDrafts(initialPrizes));
  const [successPoints, setSuccessPoints] = useState(initialAccusationRewards.successPoints);
  const [failurePoints, setFailurePoints] = useState(initialAccusationRewards.failurePoints);
  const [accusationLimit, setAccusationLimit] = useState(initialAccusationRewards.accusationLimit);
  const [error, setError] = useState<string | null>(null);

  function updateDraft(index: 0 | 1 | 2, patch: Partial<PrizeDraft>) {
    setDrafts((current) => {
      const next = [...current] as [PrizeDraft, PrizeDraft, PrizeDraft];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const prizes: Prize[] = drafts.map((draft, index) => {
      const prize: Prize = {
        rank: (index + 1) as 1 | 2 | 3,
        name: draft.name.trim(),
      };
      const description = draft.description.trim();
      if (description) {
        prize.description = description;
      }
      return prize;
    });

    const accusationRewards: AccusationRewardsDraft = {
      successPoints,
      failurePoints,
      accusationLimit,
    };

    try {
      await onSaveAndOpenLobby(prizes, accusationRewards);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <form className="flex flex-col gap-5 pb-36" onSubmit={onSubmit}>
      <header className="host-phase-status">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={`${entryLabelSm} text-[var(--on-primary)]/85`}>{t("host.setup.phaseEyebrow")}</span>
          <h1 className="player-entry__headline text-[var(--on-primary)]">{t("host.setup.heading")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
            {t("host.setup.stepBadge")}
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

      <p className="player-entry__intro">{t("host.setup.intro")}</p>

      <section className="flex flex-col gap-2">
        <h2 className="player-entry__section-title">{t("host.setup.scoringTitle")}</h2>
        <article className={entryCard}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col">
              <span className={entryLabel}>{t("host.setup.missionPointsLabel")}</span>
              <span className={entryHint}>{t("host.setup.missionPointsHint")}</span>
            </div>
            <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
              {t("host.setup.missionPointsValue")}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <div className="flex flex-col">
              <span className={entryLabel}>{t("host.setup.successPoints")}</span>
              <span className={entryHint}>{t("host.setup.successHint")}</span>
            </div>
            <Stepper
              value={successPoints}
              min={0}
              max={100}
              format={(value) => `+${value}`}
              valueClassName="text-[var(--primary)]"
              decreaseLabel={t("host.setup.stepDown", { field: t("host.setup.successPoints") })}
              increaseLabel={t("host.setup.stepUp", { field: t("host.setup.successPoints") })}
              onChange={setSuccessPoints}
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <div className="flex flex-col">
              <span className={entryLabel}>{t("host.setup.failurePoints")}</span>
              <span className={entryHint}>{t("host.setup.failureHint")}</span>
            </div>
            <Stepper
              value={failurePoints}
              min={0}
              max={100}
              format={(value) => `−${value}`}
              valueClassName="text-[var(--error)]"
              decreaseLabel={t("host.setup.stepDown", { field: t("host.setup.failurePoints") })}
              increaseLabel={t("host.setup.stepUp", { field: t("host.setup.failurePoints") })}
              onChange={setFailurePoints}
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <div className="flex flex-col">
              <span className={entryLabel}>{t("host.setup.accusationLimit")}</span>
              <span className={entryHint}>{t("host.setup.limitHint")}</span>
            </div>
            <Stepper
              value={accusationLimit}
              min={1}
              max={MAX_ACCUSATION_LIMIT}
              format={(value) => String(value)}
              valueClassName="text-[var(--on-surface)]"
              decreaseLabel={t("host.setup.stepDown", { field: t("host.setup.accusationLimit") })}
              increaseLabel={t("host.setup.stepUp", { field: t("host.setup.accusationLimit") })}
              onChange={setAccusationLimit}
            />
          </div>

          <p className={`${entryHint} border-t border-[var(--outline-variant)] pt-3`}>
            {t("host.setup.accusationRewardsHint", {
              success: DEFAULT_ACCUSATION_SUCCESS_POINTS,
              failure: DEFAULT_ACCUSATION_FAILURE_POINTS,
              limit: DEFAULT_ACCUSATION_LIMIT,
            })}
          </p>
        </article>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="player-entry__section-title">{t("host.setup.prizesTitle")}</h2>
        <div className="flex flex-col gap-3">
          {drafts.map((draft, index) => {
            const rank = (index + 1) as 1 | 2 | 3;
            return (
              <fieldset key={rank} className={entryCard}>
                <legend className={`px-1 ${entryLabel}`}>{t("host.setup.prizeRank", { rank })}</legend>
                <label className="flex flex-col gap-1">
                  <span className={entryLabel}>{t("host.setup.prizeName")}</span>
                  <input
                    required
                    value={draft.name}
                    onChange={(event) => updateDraft(index as 0 | 1 | 2, { name: event.target.value })}
                    className={`${entryInput} bg-[var(--surface-container-low)] py-2`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={entryLabel}>{t("host.setup.prizeDescription")}</span>
                  <textarea
                    value={draft.description}
                    rows={2}
                    onChange={(event) =>
                      updateDraft(index as 0 | 1 | 2, {
                        description: event.target.value,
                      })
                    }
                    className={`${entryInput} bg-[var(--surface-container-low)] py-2`}
                  />
                </label>
              </fieldset>
            );
          })}
        </div>
      </section>

      {error ? (
        <div
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-[14px] leading-[20px] text-[var(--on-error-container)]"
          role="alert"
        >
          <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-md flex-col gap-2 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="submit" disabled={busy} className={entryPrimaryButton}>
          {busy ? (
            <Icon name="progress_activity" className="icon-spin text-[16px]" />
          ) : (
            <Icon name="qr_code_2" className="text-[16px]" />
          )}
          <span>{busy ? t("host.setup.saving") : t("host.setup.openLobby")}</span>
        </button>
        {onRequestCancel ? (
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
    </form>
  );
}
