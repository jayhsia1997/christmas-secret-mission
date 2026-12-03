import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import type { Difficulty, GameMission, Submission } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { entryHint, entryLabelSm } from "./entryStyles";

type Props = {
  mission: GameMission;
  submission: Submission | undefined;
  locale: AppLocale;
  revealed: boolean;
  paused: boolean;
  busy: boolean;
  submittingThis: boolean;
  onReveal: () => void;
  onHide: () => void;
  onSubmit: (mission: GameMission) => Promise<void>;
};

export const DIFFICULTY_ORDER: readonly Difficulty[] = ["Easy", "Medium", "Hard"];

const DIFFICULTY_STARS: Record<Difficulty, string> = {
  Easy: "★☆☆",
  Medium: "★★☆",
  Hard: "★★★",
};

export function difficultyTone(difficulty: Difficulty): string {
  if (difficulty === "Easy") {
    return "bg-[var(--primary-container)] text-[var(--on-primary-container)]";
  }
  if (difficulty === "Medium") {
    return "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]";
  }
  return "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]";
}

type MissionStatusKind = "voided" | "approved" | "pending" | "rejected" | "eligible";

function missionStatus(mission: GameMission, submission: Submission | undefined): MissionStatusKind {
  if (mission.voided) {
    return "voided";
  }
  if (submission?.status === "approved") {
    return "approved";
  }
  if (submission?.status === "pending") {
    return "pending";
  }
  if (submission?.status === "rejected") {
    return "rejected";
  }
  return "eligible";
}

function statusChipStyle(status: MissionStatusKind): { className: string; icon: string | null } {
  switch (status) {
    case "voided":
      return {
        className: "bg-[var(--error-container)] text-[var(--on-error-container)]",
        icon: "block",
      };
    case "approved":
      return {
        className: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
        icon: "verified",
      };
    case "pending":
      return {
        className: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
        icon: "schedule",
      };
    case "rejected":
      return {
        className: "bg-[var(--error-container)] text-[var(--on-error-container)]",
        icon: "error",
      };
    case "eligible":
      return {
        className: "bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]",
        icon: null,
      };
  }
}

export function PlayerMissionCard({
  mission,
  submission,
  locale,
  revealed,
  paused,
  busy,
  submittingThis,
  onReveal,
  onHide,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  const difficultyLabel = t(`player.play.difficulty.${mission.difficulty}`);
  const status = missionStatus(mission, submission);
  const chip = statusChipStyle(status);
  const canSubmit = status === "eligible" || status === "rejected";

  return (
    <article
      aria-label={t("player.play.missionCardLabel", { difficulty: difficultyLabel })}
      className={`flex flex-col gap-3 rounded-[var(--radius-md)] border bg-[var(--surface-container-lowest)] p-4 transition-colors duration-100 ease-out ${
        revealed ? "border-[var(--primary)]" : "border-[var(--outline-variant)]"
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-0.5 ${entryLabelSm} ${difficultyTone(mission.difficulty)}`}
          >
            <span>{difficultyLabel}</span>
            <span aria-hidden="true">{DIFFICULTY_STARS[mission.difficulty]}</span>
          </span>
          <span className="font-[family-name:var(--font-mono)] text-[13px] leading-[18px] font-medium tracking-[0.3px] text-[var(--primary)] tabular-nums">
            {t("player.play.pointsValue", { points: mission.points })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${entryLabelSm} ${chip.className}`}
          >
            {chip.icon ? <Icon name={chip.icon} className="text-[14px]" /> : null}
            <span>{t(`player.play.status.${status}`)}</span>
          </span>
          {revealed ? (
            <button
              type="button"
              onClick={onHide}
              className={`inline-flex items-center gap-1 rounded-[var(--radius)] border-0 bg-[var(--surface-container-low)] px-2.5 py-1 ${entryLabelSm} text-[var(--on-surface-variant)] transition-colors duration-100 hover:bg-[var(--surface-container)]`}
            >
              <Icon name="visibility_off" className="text-[15px]" />
              <span>{t("player.play.hideButton")}</span>
            </button>
          ) : null}
        </div>
      </header>

      {!revealed ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius)] bg-[var(--primary)] px-4 py-5 text-center text-[var(--on-primary)]">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--primary-container)] text-[var(--on-primary-container)]">
            <Icon name="visibility_off" className="text-[22px]" />
          </span>
          <div className="flex flex-col gap-1">
            <p className="player-entry__text font-[family-name:var(--font-display)] text-[20px] leading-[26px] font-bold text-[var(--on-primary)]">
              {t("player.play.concealedTitle")}
            </p>
            <p className="player-entry__text text-[13px] leading-[19px] text-[var(--on-primary)]/90 text-pretty">
              {t("player.play.concealedHint")}
            </p>
          </div>
          <button
            type="button"
            onClick={onReveal}
            className={`inline-flex items-center gap-1.5 rounded-full border-0 bg-[var(--secondary-container)] px-4 py-2 ${entryLabelSm} text-[var(--on-secondary-container)] transition-opacity duration-100 hover:opacity-90`}
          >
            <Icon name="visibility" className="text-[16px]" />
            <span>{t("player.play.revealButton")}</span>
          </button>
        </div>
      ) : (
        <>
          <p className="player-entry__text text-[15px] leading-[23px] font-medium text-[var(--on-surface)] text-pretty break-words">
            {missionDescription(mission, locale)}
          </p>

          <footer className="flex flex-col gap-2 border-t border-[var(--outline-variant)] pt-3">
            {status === "voided" ? (
              <p className={`player-entry__text inline-flex items-center gap-1.5 ${entryLabelSm} text-[var(--error)]`}>
                <Icon name="block" className="text-[16px]" />
                <span>{t("player.play.voided")}</span>
              </p>
            ) : null}

            {status === "approved" ? (
              <p
                className={`player-entry__text inline-flex items-center gap-1.5 ${entryLabelSm} text-[var(--success)]`}
              >
                <Icon name="verified" className="text-[16px]" />
                <span>{t("player.play.submission.approved")}</span>
              </p>
            ) : null}

            {status === "pending" ? (
              <>
                <button
                  type="button"
                  disabled
                  className="inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container)] px-4 py-3 text-[14px] leading-[18px] font-semibold text-[var(--outline)]"
                >
                  <Icon name="schedule" className="text-[18px]" />
                  <span>{t("player.play.submission.pending")}</span>
                </button>
                <p className={`player-entry__text text-center ${entryHint}`}>
                  {t("player.play.submission.pendingHint")}
                </p>
              </>
            ) : null}

            {canSubmit ? (
              <>
                {status === "rejected" ? (
                  <p
                    className={`player-entry__text inline-flex items-center gap-1.5 ${entryLabelSm} text-[var(--error)]`}
                  >
                    <Icon name="error" className="text-[16px]" />
                    <span>{t("player.play.submission.rejected")}</span>
                  </p>
                ) : null}
                <button
                  type="button"
                  disabled={paused || busy}
                  onClick={() => void onSubmit(mission)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius)] border-0 bg-[var(--primary)] px-4 py-3 text-[14px] leading-[18px] font-semibold tracking-[0.1px] text-[var(--on-primary)] transition-opacity duration-100 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Icon
                    name={submittingThis ? "progress_activity" : status === "rejected" ? "replay" : "task_alt"}
                    className={`text-[18px]${submittingThis ? " icon-spin" : ""}`}
                  />
                  <span>
                    {submittingThis
                      ? t("player.play.submitting")
                      : status === "rejected"
                        ? t("player.play.submitRetry")
                        : t("player.play.submit")}
                  </span>
                </button>
                <p className={`player-entry__text text-center ${entryHint}`}>{t("player.play.submitHint")}</p>
              </>
            ) : null}
          </footer>
        </>
      )}
    </article>
  );
}
