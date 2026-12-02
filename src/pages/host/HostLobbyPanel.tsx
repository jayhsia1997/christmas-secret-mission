import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import QRCode from 'qrcode'
import type { Game } from '../../domain/game/types'
import { buildJoinUrl } from '../../domain/game/gameCode'

type Props = {
  game: Game
}

export function HostLobbyPanel({ game }: Props) {
  const { t } = useTranslation()
  const joinUrl = buildJoinUrl(window.location.origin, game.gameCode)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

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
          {t('host.lobby.controlsTitle')}
        </p>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {t('host.lobby.waiting')}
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
