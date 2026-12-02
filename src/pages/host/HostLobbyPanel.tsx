import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { buildJoinUrl } from '../../domain/game/gameCode'
import type { Game, Player } from '../../domain/game/types'

type Props = {
  game: Game
  players: Player[]
  busy?: boolean
  onKick: (playerId: string) => Promise<void>
  onReissue: (playerId: string) => Promise<void>
}

export function HostLobbyPanel({
  game,
  players,
  busy,
  onKick,
  onReissue,
}: Props) {
  const { t } = useTranslation()
  const joinUrl = buildJoinUrl(window.location.origin, game.gameCode)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#10251b', light: '#f3efe6' },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url)
          setQrError(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setQrError(error instanceof Error ? error.message : String(error))
        }
      })

    return () => {
      cancelled = true
    }
  }, [joinUrl])

  async function copyJoinLink() {
    await navigator.clipboard.writeText(joinUrl)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className="flex max-w-md flex-col gap-5">
      <p className="text-sm text-[var(--muted)]">{t('host.lobby.intro')}</p>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          {t('host.lobby.gameCode')}
        </p>
        <p className="mt-2 font-[family-name:var(--font-display)] text-4xl tracking-[0.2em] text-[var(--ink)]">
          {game.gameCode}
        </p>
        <p className="mt-3 break-all text-sm text-[var(--muted)]">{joinUrl}</p>
      </div>

      <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('host.lobby.qrTitle')}
        </p>
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={t('host.lobby.qrAlt', { code: game.gameCode })}
            className="h-60 w-60 rounded-lg bg-[var(--ink)]"
          />
        ) : qrError ? (
          <p className="text-sm text-red-300" role="alert">
            {qrError}
          </p>
        ) : (
          <p className="text-sm text-[var(--muted)]">{t('host.lobby.qrLoading')}</p>
        )}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('host.lobby.playersTitle', { count: players.length })}
        </p>
        {players.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t('host.lobby.waiting')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {players.map((player) => (
              <li
                key={player.id}
                className="rounded-lg border border-[var(--line)] p-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl" aria-hidden>
                    {t(`player.avatars.${player.avatarId}.glyph`)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--ink)]">
                      {player.nickname}
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      {player.uid === null
                        ? t('host.lobby.reissueOpen')
                        : t('host.lobby.bound')}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || player.uid === null}
                    onClick={() => {
                      setActionError(null)
                      void onReissue(player.id).catch((error: unknown) => {
                        setActionError(
                          error instanceof Error ? error.message : String(error),
                        )
                      })
                    }}
                    className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-50"
                  >
                    {t('host.lobby.reissue')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setActionError(null)
                      void onKick(player.id).catch((error: unknown) => {
                        setActionError(
                          error instanceof Error ? error.message : String(error),
                        )
                      })
                    }}
                    className="rounded-lg border border-red-400/40 px-3 py-2 text-sm text-red-200 disabled:opacity-50"
                  >
                    {t('host.lobby.kick')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {actionError ? (
          <p className="mt-3 text-sm text-red-300" role="alert">
            {actionError}
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('host.lobby.controlsTitle')}
        </p>
        <button
          type="button"
          onClick={() => void copyJoinLink()}
          className="mt-4 w-full rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)]"
        >
          {copied ? t('host.lobby.copied') : t('host.lobby.copyLink')}
        </button>
      </div>
    </section>
  )
}
