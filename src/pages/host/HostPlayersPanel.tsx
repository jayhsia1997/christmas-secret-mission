import { useState } from "react";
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
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  function clearDraft(playerId: string) {
    setDrafts((current) => {
      if (!(playerId in current)) {
        return current;
      }
      const next = { ...current };
      delete next[playerId];
      return next;
    });
  }

  function commitDraft(player: Player) {
    const raw = drafts[player.id];
    if (raw === undefined) {
      return;
    }
    clearDraft(player.id);
    const trimmed = raw.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      return;
    }
    const targetScore = Number.parseInt(trimmed, 10);
    const delta = targetScore - player.score;
    if (delta !== 0) {
      void onAdjustScore(player.id, delta);
    }
  }

  return (
    <section
      aria-label={t("host.play.scoresSectionAria")}
      className="flex h-full flex-col gap-4 rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-5"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="player-entry__section-title flex items-center gap-1.5">
          <Icon name="group" className="text-[18px] text-[var(--primary)]" />
          <span>{t("host.play.scoresTitle", { count: rankedPlayers.length })}</span>
        </h2>
        <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">{t("host.play.scoresHint")}</p>
      </div>

      {rankedPlayers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--outline-variant)] bg-[var(--surface)] px-4 py-6 text-center">
          <p className="player-entry__text text-sm text-[var(--on-surface-variant)]">{t("host.play.scoresEmpty")}</p>
        </div>
      ) : (
        <ul className="m-0 flex max-h-[32rem] list-none flex-col gap-2.5 overflow-y-auto p-0">
          {rankedPlayers.map((player, index) => {
            const approvedCount = approvedCountByPlayerId.get(player.id) ?? 0;
            const isLeader = index === 0 && player.score > 0;
            const inputValue = drafts[player.id] ?? String(player.score);

            return (
              <li key={player.id}>
                <article
                  aria-label={player.nickname}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2.5"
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
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-0 text-[var(--on-surface)] disabled:opacity-60"
                    >
                      <Icon name="remove" className="text-[18px]" />
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={busy}
                      aria-label={t("host.play.scoreInputAria", { name: player.nickname })}
                      value={inputValue}
                      onFocus={() => setDrafts((current) => ({ ...current, [player.id]: String(player.score) }))}
                      onChange={(event) => setDrafts((current) => ({ ...current, [player.id]: event.target.value }))}
                      onBlur={() => commitDraft(player)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.currentTarget.blur();
                        } else if (event.key === "Escape") {
                          clearDraft(player.id);
                          event.currentTarget.blur();
                        }
                      }}
                      className="h-8 w-14 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-1 text-center font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--primary)] tabular-nums focus:border-[var(--primary)] focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t("host.play.scorePlusAria", { name: player.nickname })}
                      onClick={() => void onAdjustScore(player.id, 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--primary)]/25 bg-[var(--primary-container)] p-0 text-[var(--on-primary-container)] disabled:opacity-60"
                    >
                      <Icon name="add" className="text-[18px]" />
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
