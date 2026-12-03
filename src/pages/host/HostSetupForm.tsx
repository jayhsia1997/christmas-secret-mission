import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Prize } from "../../domain/game/types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
  MAX_ACCUSATION_LIMIT,
} from "../../domain/game/types";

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
  decreaseLabel,
  increaseLabel,
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  format: (value: number) => string;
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
        className="flex h-8 w-8 items-center justify-center rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] font-[family-name:var(--font-mono)] text-sm disabled:opacity-40"
      >
        −
      </button>
      <span className="w-14 text-center font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
        {format(value)}
      </span>
      <button
        type="button"
        aria-label={increaseLabel}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-8 w-8 items-center justify-center rounded bg-[var(--primary-container)] font-[family-name:var(--font-mono)] text-sm text-[var(--on-primary-container)] disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

export function HostSetupForm({ initialPrizes, initialAccusationRewards, busy, onSaveAndOpenLobby }: Props) {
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

  const fieldClass =
    "w-full rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-sm text-[var(--on-surface)] outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]";

  return (
    <form className="flex flex-col gap-6 pb-24" onSubmit={onSubmit}>
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
            {t("host.setup.phaseEyebrow")}
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[var(--on-surface)]">
            {t("host.setup.heading")}
          </h2>
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.setup.intro")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
          {t("host.setup.stepBadge")}
        </span>
      </header>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold text-[var(--on-surface)]">{t("host.setup.scoringTitle")}</h3>
        <article className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-[var(--on-surface)]">
                {t("host.setup.missionPointsLabel")}
              </span>
              <span className="text-xs text-[var(--on-surface-variant)]">{t("host.setup.missionPointsHint")}</span>
            </div>
            <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
              {t("host.setup.missionPointsValue")}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-[var(--on-surface)]">{t("host.setup.successPoints")}</span>
              <span className="text-xs text-[var(--on-surface-variant)]">{t("host.setup.successHint")}</span>
            </div>
            <Stepper
              value={successPoints}
              min={0}
              max={100}
              format={(value) => `+${value}`}
              decreaseLabel={t("host.setup.stepDown", { field: t("host.setup.successPoints") })}
              increaseLabel={t("host.setup.stepUp", { field: t("host.setup.successPoints") })}
              onChange={setSuccessPoints}
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-[var(--on-surface)]">{t("host.setup.failurePoints")}</span>
              <span className="text-xs text-[var(--on-surface-variant)]">{t("host.setup.failureHint")}</span>
            </div>
            <Stepper
              value={failurePoints}
              min={0}
              max={100}
              format={(value) => `−${value}`}
              decreaseLabel={t("host.setup.stepDown", { field: t("host.setup.failurePoints") })}
              increaseLabel={t("host.setup.stepUp", { field: t("host.setup.failurePoints") })}
              onChange={setFailurePoints}
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-[var(--on-surface)]">{t("host.setup.accusationLimit")}</span>
              <span className="text-xs text-[var(--on-surface-variant)]">{t("host.setup.limitHint")}</span>
            </div>
            <Stepper
              value={accusationLimit}
              min={1}
              max={MAX_ACCUSATION_LIMIT}
              format={(value) => String(value)}
              decreaseLabel={t("host.setup.stepDown", { field: t("host.setup.accusationLimit") })}
              increaseLabel={t("host.setup.stepUp", { field: t("host.setup.accusationLimit") })}
              onChange={setAccusationLimit}
            />
          </div>

          <p className="border-t border-[var(--outline-variant)] pt-3 text-xs text-[var(--on-surface-variant)]">
            {t("host.setup.accusationRewardsHint", {
              success: DEFAULT_ACCUSATION_SUCCESS_POINTS,
              failure: DEFAULT_ACCUSATION_FAILURE_POINTS,
              limit: DEFAULT_ACCUSATION_LIMIT,
            })}
          </p>
        </article>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold text-[var(--on-surface)]">{t("host.setup.prizesTitle")}</h3>
        <div className="flex flex-col gap-3">
          {drafts.map((draft, index) => {
            const rank = (index + 1) as 1 | 2 | 3;
            return (
              <fieldset
                key={rank}
                className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
              >
                <legend className="px-1 text-sm font-semibold text-[var(--on-surface)]">
                  {t("host.setup.prizeRank", { rank })}
                </legend>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-[var(--on-surface)]">{t("host.setup.prizeName")}</span>
                  <input
                    required
                    value={draft.name}
                    onChange={(event) => updateDraft(index as 0 | 1 | 2, { name: event.target.value })}
                    className={fieldClass}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-[var(--on-surface)]">{t("host.setup.prizeDescription")}</span>
                  <textarea
                    value={draft.description}
                    rows={2}
                    onChange={(event) =>
                      updateDraft(index as 0 | 1 | 2, {
                        description: event.target.value,
                      })
                    }
                    className={fieldClass}
                  />
                </label>
              </fieldset>
            );
          })}
        </div>
      </section>

      {error ? (
        <p className="text-sm text-[var(--error)]" role="alert">
          {error}
        </p>
      ) : null}

      <div className="fixed bottom-0 left-0 right-0 z-10 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3">
        <div className="mx-auto w-full max-w-md">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center rounded bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-60"
          >
            {busy ? t("host.setup.saving") : t("host.setup.openLobby")}
          </button>
        </div>
      </div>
    </form>
  );
}
