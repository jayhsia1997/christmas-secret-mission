import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import type { Player } from "../../domain/game/types";

type Props = {
  self: Player;
  players: Player[];
  gameCode: string;
  busy?: boolean;
  onSwitchPlayer?: () => Promise<void>;
};

export function PlayerLobbyView({ self, players, gameCode, busy, onSwitchPlayer }: Props) {
  const { t } = useTranslation();

  return (
    <section className="flex max-w-md flex-col gap-5">
      <p className="text-sm text-[var(--muted)]">{t("player.lobby.intro")}</p>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">{t("player.lobby.you")}</p>
        <div className="mt-3 flex items-center gap-3">
          <AvatarBadge avatarId={self.avatarId} size="lg" />
          <div>
            <p className="font-[family-name:var(--font-display)] text-2xl text-[var(--ink)]">{self.nickname}</p>
            <p className="text-sm text-[var(--muted)]">{t("player.lobby.gameCode", { code: gameCode })}</p>
          </div>
        </div>
        {onSwitchPlayer ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onSwitchPlayer()}
            className="mt-4 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-50"
          >
            {t("player.lobby.switchPlayer")}
          </button>
        ) : null}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t("player.lobby.playersTitle", { count: players.length })}
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {players.map((player) => (
            <li key={player.id} className="flex items-center gap-3 rounded-lg border border-[var(--line)] px-3 py-2">
              <AvatarBadge avatarId={player.avatarId} size="sm" />
              <span className="text-sm font-semibold text-[var(--ink)]">
                {player.nickname}
                {player.id === self.id ? ` ${t("player.lobby.youSuffix")}` : ""}
              </span>
              {player.uid === null ? (
                <span className="ml-auto text-xs text-[var(--focus)]">{t("player.lobby.reissueOpen")}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      <p className="text-sm text-[var(--muted)]">{t("player.lobby.waiting")}</p>
    </section>
  );
}
