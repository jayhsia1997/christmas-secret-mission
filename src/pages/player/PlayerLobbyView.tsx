import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import type { Game, Player } from "../../domain/game/types";

type Props = {
  self: Player;
  players: Player[];
  game: Game;
  busy?: boolean;
  onSwitchPlayer?: () => Promise<void>;
};

export function PlayerLobbyView({ self, players, game, busy, onSwitchPlayer }: Props) {
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
            {t("player.lobby.phaseEyebrow")}
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[var(--on-surface)]">
            {t("player.lobby.heading")}
          </h2>
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("player.lobby.intro")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
          {t("player.lobby.waitingBadge")}
        </span>
      </header>

      <article className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
          {t("player.lobby.you")}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <AvatarBadge avatarId={self.avatarId} size="lg" />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-2xl text-[var(--on-surface)]">{self.nickname}</p>
            <p className="mt-1 font-[family-name:var(--font-mono)] text-sm tracking-[0.08em] text-[var(--primary)] tabular-nums">
              {t("player.lobby.gameCode", { code: game.gameCode })}
            </p>
          </div>
        </div>
        {onSwitchPlayer ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onSwitchPlayer()}
            className="mt-4 w-full rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-sm font-semibold text-[var(--on-surface)] disabled:opacity-50"
          >
            {t("player.lobby.switchPlayer")}
          </button>
        ) : null}
      </article>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold text-[var(--on-surface)]">{t("player.lobby.rulesTitle")}</h3>
        <article className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[var(--on-surface)]">{t("player.lobby.missionsPerPlayer")}</span>
            <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
              {t("player.lobby.missionsPerPlayerValue")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <span className="text-sm text-[var(--on-surface)]">{t("player.lobby.missionPoints")}</span>
            <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
              {t("player.lobby.missionPointsValue")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
            <span className="text-sm text-[var(--on-surface)]">{t("player.lobby.accusationRules")}</span>
            <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--on-surface-variant)]">
              {t("player.lobby.accusationRulesValue", {
                success: game.accusationSuccessPoints,
                failure: game.accusationFailurePoints,
                limit: game.accusationLimit,
              })}
            </span>
          </div>
        </article>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold text-[var(--on-surface)]">
          {t("player.lobby.playersTitle", { count: players.length })}
        </h3>
        <ul className="flex flex-col gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
          {players.map((player) => (
            <li
              key={player.id}
              className="flex items-center gap-3 rounded border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2"
            >
              <AvatarBadge avatarId={player.avatarId} size="sm" />
              <span className="truncate text-sm font-semibold text-[var(--on-surface)]">
                {player.nickname}
                {player.id === self.id ? ` ${t("player.lobby.youSuffix")}` : ""}
              </span>
              {player.uid === null ? (
                <span className="ml-auto shrink-0 text-xs font-semibold text-[var(--secondary)]">
                  {t("player.lobby.reissueOpen")}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <p className="rounded border border-[var(--outline-variant)] bg-[var(--primary-container)] px-3 py-2 text-sm text-[var(--on-primary-container)]">
        {t("player.lobby.waiting")}
      </p>
    </section>
  );
}
