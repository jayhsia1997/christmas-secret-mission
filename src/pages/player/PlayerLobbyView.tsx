import { useTranslation } from 'react-i18next'
import type { Player } from '../../domain/game/types'

type Props = {
  self: Player
  players: Player[]
  gameCode: string
}

export function PlayerLobbyView({ self, players, gameCode }: Props) {
  const { t } = useTranslation()

  return (
    <section className="flex max-w-md flex-col gap-5">
      <p className="text-sm text-[var(--muted)]">{t('player.lobby.intro')}</p>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          {t('player.lobby.you')}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <span className="text-3xl" aria-hidden>
            {t(`player.avatars.${self.avatarId}.glyph`)}
          </span>
          <div>
            <p className="font-[family-name:var(--font-display)] text-2xl text-[var(--ink)]">
              {self.nickname}
            </p>
            <p className="text-sm text-[var(--muted)]">
              {t('player.lobby.gameCode', { code: gameCode })}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('player.lobby.playersTitle', { count: players.length })}
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {players.map((player) => (
            <li
              key={player.id}
              className="flex items-center gap-3 rounded-lg border border-[var(--line)] px-3 py-2"
            >
              <span aria-hidden>{t(`player.avatars.${player.avatarId}.glyph`)}</span>
              <span className="text-sm text-[var(--ink)]">
                {player.nickname}
                {player.id === self.id ? ` ${t('player.lobby.youSuffix')}` : ''}
              </span>
              {player.uid === null ? (
                <span className="ml-auto text-xs text-[var(--focus)]">
                  {t('player.lobby.reissueOpen')}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      <p className="text-sm text-[var(--muted)]">{t('player.lobby.waiting')}</p>
    </section>
  )
}
