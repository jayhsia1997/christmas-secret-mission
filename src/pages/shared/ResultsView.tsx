import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import { rankPlayers } from "../../domain/game/rankPlayers";
import type { Game, Player } from "../../domain/game/types";

type Props = {
  game: Game;
  players: Player[];
  titleKey: string;
  introKey: string;
};

export function ResultsView({ game, players, titleKey, introKey }: Props) {
  const { t } = useTranslation();
  const ranked = useMemo(() => rankPlayers(players), [players]);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const recipients = game.prizeRecipients ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm font-medium text-[var(--accent)]">{t("results.phaseLabel")}</p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[var(--ink)]">{t(titleKey)}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{t(introKey)}</p>
      </div>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{t("results.leaderboardTitle")}</h3>
        <ol className="flex flex-col gap-2">
          {ranked.map((player, index) => (
            <li
              key={player.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-3 text-sm"
            >
              <span className="flex items-center gap-2 text-[var(--ink)]">
                <span className="w-5 tabular-nums text-[var(--muted)]">{index + 1}</span>
                <AvatarBadge avatarId={player.avatarId} size="sm" />
                {player.nickname}
              </span>
              <span className="tabular-nums font-medium text-[var(--ink)]">{player.score}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{t("results.prizesTitle")}</h3>
        <ul className="flex flex-col gap-3">
          {game.prizes.map((prize) => {
            const recipientId = recipients.find((item) => item.rank === prize.rank)?.playerId;
            const recipient = recipientId ? playersById.get(recipientId) : undefined;
            return (
              <li key={prize.rank} className="rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                  {t("results.prizeRank", { rank: prize.rank })}
                </p>
                <p className="mt-1 text-base font-semibold text-[var(--ink)]">{prize.name}</p>
                {prize.description ? <p className="mt-1 text-sm text-[var(--muted)]">{prize.description}</p> : null}
                <div className="mt-2 flex items-center gap-2 text-sm text-[var(--ink)]">
                  {recipient ? <AvatarBadge avatarId={recipient.avatarId} size="sm" /> : null}
                  <span>{recipient?.nickname ?? t("results.recipientMissing")}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
