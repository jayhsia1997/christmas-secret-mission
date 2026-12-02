import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Prize } from '../../domain/game/types'

type PrizeDraft = {
  name: string
  description: string
}

type Props = {
  initialPrizes: Prize[]
  busy: boolean
  onSaveAndOpenLobby: (prizes: Prize[]) => Promise<void>
}

function toDrafts(prizes: Prize[]): [PrizeDraft, PrizeDraft, PrizeDraft] {
  const byRank = new Map(prizes.map((prize) => [prize.rank, prize]))
  return [1, 2, 3].map((rank) => {
    const prize = byRank.get(rank as 1 | 2 | 3)
    return {
      name: prize?.name ?? '',
      description: prize?.description ?? '',
    }
  }) as [PrizeDraft, PrizeDraft, PrizeDraft]
}

export function HostSetupForm({
  initialPrizes,
  busy,
  onSaveAndOpenLobby,
}: Props) {
  const { t } = useTranslation()
  const [drafts, setDrafts] = useState(() => toDrafts(initialPrizes))
  const [error, setError] = useState<string | null>(null)

  function updateDraft(index: 0 | 1 | 2, patch: Partial<PrizeDraft>) {
    setDrafts((current) => {
      const next = [...current] as [PrizeDraft, PrizeDraft, PrizeDraft]
      next[index] = { ...next[index], ...patch }
      return next
    })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const prizes: Prize[] = drafts.map((draft, index) => {
      const prize: Prize = {
        rank: (index + 1) as 1 | 2 | 3,
        name: draft.name.trim(),
      }
      const description = draft.description.trim()
      if (description) {
        prize.description = description
      }
      return prize
    })

    try {
      await onSaveAndOpenLobby(prizes)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <form className="flex max-w-md flex-col gap-5" onSubmit={onSubmit}>
      <p className="text-sm text-[var(--muted)]">{t('host.setup.intro')}</p>

      {drafts.map((draft, index) => {
        const rank = (index + 1) as 1 | 2 | 3
        return (
          <fieldset
            key={rank}
            className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4"
          >
            <legend className="px-1 text-sm font-semibold text-[var(--ink)]">
              {t('host.setup.prizeRank', { rank })}
            </legend>
            <label className="flex flex-col gap-1 text-sm">
              <span>{t('host.setup.prizeName')}</span>
              <input
                required
                value={draft.name}
                onChange={(event) =>
                  updateDraft(index as 0 | 1 | 2, { name: event.target.value })
                }
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--focus)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{t('host.setup.prizeDescription')}</span>
              <textarea
                value={draft.description}
                rows={2}
                onChange={(event) =>
                  updateDraft(index as 0 | 1 | 2, {
                    description: event.target.value,
                  })
                }
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--focus)]"
              />
            </label>
          </fieldset>
        )
      })}

      {error ? (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)] disabled:opacity-60"
      >
        {busy ? t('host.setup.saving') : t('host.setup.openLobby')}
      </button>
    </form>
  )
}
