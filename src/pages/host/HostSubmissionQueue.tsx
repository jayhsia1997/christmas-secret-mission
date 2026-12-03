import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { Difficulty, Player, Submission } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";

type Props = {
  pendingSubmissions: Submission[];
  playersById: Map<string, Player>;
  catalogById: Map<string, CatalogMission>;
  locale: AppLocale;
  busy: boolean;
  busyAction: string | null;
  onApprove: (submissionId: string) => Promise<void>;
  onReject: (submissionId: string) => Promise<void>;
};

const DIFFICULTY_BADGE: Record<Difficulty, string> = {
  Easy: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
  Medium: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  Hard: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
};

export function HostSubmissionQueue({
  pendingSubmissions,
  playersById,
  catalogById,
  locale,
  busy,
  busyAction,
  onApprove,
  onReject,
}: Props) {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t("host.play.queueSectionAria")}
      className="flex h-full flex-col gap-4 rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="player-entry__section-title flex items-center gap-1.5">
          <Icon name="assignment" className="text-[18px] text-[var(--primary)]" />
          <span>{t("host.play.queueTitle", { count: pendingSubmissions.length })}</span>
        </h2>
        {pendingSubmissions.length > 0 ? (
          <span className="rounded-full bg-[var(--secondary-container)] px-2.5 py-0.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-secondary-container)] tabular-nums">
            {pendingSubmissions.length}
          </span>
        ) : null}
      </div>

      {pendingSubmissions.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--outline-variant)] bg-[var(--surface)] px-4 py-8 text-center">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--primary-container)] text-[var(--on-primary-container)]">
            <Icon name="task_alt" className="text-[20px]" />
          </span>
          <p className="player-entry__text text-sm font-semibold text-[var(--on-surface)]">
            {t("host.play.queueEmpty")}
          </p>
          <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">{t("host.play.queueEmptyHint")}</p>
        </div>
      ) : (
        <ul className="m-0 flex max-h-[32rem] list-none flex-col gap-3 overflow-y-auto p-0">
          {pendingSubmissions.map((submission) => {
            const seat = playersById.get(submission.playerId);
            const mission = catalogById.get(submission.missionId);
            const playerName = seat?.nickname ?? submission.playerId;
            const approving = busyAction === `approve:${submission.id}`;
            const rejecting = busyAction === `reject:${submission.id}`;

            return (
              <li key={submission.id}>
                <article
                  aria-label={t("host.play.submissionCardAria", { name: playerName })}
                  className="flex flex-col gap-3 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface)] p-4"
                >
                  <header className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {seat ? <PresetAvatar avatarId={seat.avatarId} /> : null}
                      <div className="min-w-0">
                        <p className="player-entry__text truncate text-sm font-semibold text-[var(--on-surface)]">
                          {t("host.play.submittedBy", { name: playerName })}
                        </p>
                        {mission ? (
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${DIFFICULTY_BADGE[mission.difficulty]}`}
                          >
                            {t(`host.play.difficulty.${mission.difficulty}`)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {mission ? (
                      <span className="shrink-0 font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--primary)] tabular-nums">
                        {t("host.play.pointsValue", { points: mission.points })}
                      </span>
                    ) : null}
                  </header>

                  <p className="player-entry__text text-sm leading-relaxed text-[var(--on-surface-variant)]">
                    {mission ? missionDescription(mission, locale) : t("host.play.missionMissing")}
                  </p>

                  <footer className="flex items-center gap-2 border-t border-[var(--outline-variant)]/80 pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onApprove(submission.id)}
                      className="flex-1 rounded-md border-0 bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-[var(--on-primary)] transition-opacity duration-100 disabled:opacity-60"
                    >
                      {approving ? t("host.play.approving") : t("host.play.approve")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onReject(submission.id)}
                      className="flex-1 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-sm font-semibold text-[var(--tertiary)] transition-opacity duration-100 disabled:opacity-60"
                    >
                      {rejecting ? t("host.play.rejecting") : t("host.play.reject")}
                    </button>
                  </footer>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
