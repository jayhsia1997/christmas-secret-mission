import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { Player } from "../../domain/game/types";

type Props = {
  rankedPlayers: Player[];
  approvedCountByPlayerId: Map<string, number>;
  busy: boolean;
  onAdjustScore: (playerId: string, delta: number) => Promise<void>;
};

export function HostPlayersPanel({ rankedPlayers, approvedCountByPlayerId, busy, onAdjustScore }: Props) {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t("host.play.scoresSectionAria")}
      className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="player-entry__section-title flex items-center gap-1.5">
          <Icon name="group" className="text-[18px] text-[var(--primary)]" />
          <span>{t("host.play.scoresTitle", { count: rankedPlayers.length })}</span>
        </h2>
        <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">{t("host.play.scoresHint")}</p>
      </div>

      {rankedPlayers.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--outline-variant)] bg-[var(--surface)] px-4 py-6 text-center">
          <p className="player-entry__text text-sm text-[var(--on-surface-variant)]">{t("host.play.scoresEmpty")}</p>
        </div>
      ) : (
        <ul className="m-0 flex max-h-[30rem] list-none flex-col gap-2 overflow-y-auto p-0">
          {rankedPlayers.map((player, index) => {
            const approvedCount = approvedCountByPlayerId.get(player.id) ?? 0;
            const isLeader = index === 0 && player.score > 0;

            return (
              <li key={player.id}>
                <article
                  aria-label={player.nickname}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PresetAvatar avatarId={player.avatarId} emphasized={isLeader} />
                    <div className="min-w-0">
                      <p className="player-entry__text truncate text-sm font-semibold text-[var(--on-surface)]">
                        {player.nickname}
                      </p>
                      <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">
                        {t("host.play.playerProgress", { rank: index + 1, completed: approvedCount, total: 3 })}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t("host.play.scoreMinusAria", { name: player.nickname })}
                      onClick={() => void onAdjustScore(player.id, -1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] text-[var(--on-surface)] disabled:opacity-60"
                    >
                      <Icon name="remove" className="text-[16px]" />
                    </button>
                    <span className="min-w-[3.25rem] text-center font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--primary)] tabular-nums">
                      {t("host.play.scoreValue", { score: player.score })}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t("host.play.scorePlusAria", { name: player.nickname })}
                      onClick={() => void onAdjustScore(player.id, 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded bg-[var(--primary-container)] text-[var(--on-primary-container)] disabled:opacity-60"
                    >
                      <Icon name="add" className="text-[16px]" />
                    </button>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
