import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { Game, Player } from "../../domain/game/types";
import { entryLabelSm } from "./entryStyles";

type SeatState = "you" | "reclaimOpen" | "joined";

const SEAT_TONE: Record<SeatState, string> = {
  you: "text-[var(--primary)]",
  reclaimOpen: "text-[var(--secondary)]",
  joined: "text-[var(--on-surface-variant)]",
};

type Props = {
  self: Player;
  players: Player[];
  game: Game;
};

export function PlayerLobbyView({ self, players, game }: Props) {
  const { t } = useTranslation();
  const rosterHeadingId = useId();
  const ordered = [self, ...players.filter((player) => player.id !== self.id)];
  const othersCount = ordered.length - 1;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--primary-container)] p-4 text-[var(--on-primary-container)]">
        <div className="flex min-w-0 flex-col gap-1">
          <span className={entryLabelSm}>{t("player.entry.lobby.connected", { code: game.gameCode })}</span>
          <h2 className="player-entry__headline">{t("player.entry.lobby.heading")}</h2>
          <span className="text-[14px] leading-[21px]">{t("player.entry.lobby.unlock")}</span>
        </div>
        <Icon name="hourglass_top" className="text-[30px] text-[var(--primary)]" />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 id={rosterHeadingId} className="player-entry__section-title">
            {t("player.entry.lobby.playersTitle", { count: ordered.length })}
          </h3>
          <span className="font-[family-name:var(--font-mono)] text-[13px] leading-[18px] font-medium tracking-[0.3px] text-[var(--on-surface-variant)]">
            {t("player.entry.lobby.live")}
          </span>
        </div>

        <ul aria-labelledby={rosterHeadingId} className="m-0 grid list-none grid-cols-2 gap-2 p-0">
          {ordered.map((player) => {
            const isSelf = player.id === self.id;
            const seat: SeatState = isSelf ? "you" : player.uid === null ? "reclaimOpen" : "joined";
            return (
              <li
                key={player.id}
                className={`flex min-w-0 items-center gap-2 rounded-[var(--radius-md)] border bg-[var(--surface-container-lowest)] p-3 ${
                  isSelf ? "border-[var(--primary)]" : "border-[var(--outline-variant)]"
                }`}
              >
                <PresetAvatar avatarId={player.avatarId} emphasized={isSelf} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-[14px] leading-[18px] font-semibold tracking-[0.1px] [overflow-wrap:anywhere] text-[var(--on-surface)]">
                    {player.nickname}
                  </span>
                  <span className={`${entryLabelSm} ${SEAT_TONE[seat]}`}>{t(`player.entry.lobby.${seat}`)}</span>
                </span>
              </li>
            );
          })}
        </ul>

        {othersCount === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--outline-variant)] px-3 py-4 text-center text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
            {t("player.entry.lobby.empty")}
          </div>
        ) : null}
      </div>
    </section>
  );
}
