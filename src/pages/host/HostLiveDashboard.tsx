import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { AvatarBadge } from '../../components/AvatarBadge'
import type { Accusation, Game, Player, Submission } from '../../domain/game/types'
import type { CatalogMission } from '../../firebase/missions/mapMission'
import { missionDescription } from '../../domain/missionBank/missionDescription'
import type { AppLocale } from '../../i18n/resolveLocale'
import { isAppLocale } from '../../i18n/resolveLocale'

type Props = {
  game: Game
  players: Player[]
  catalog: CatalogMission[]
  submissions: Submission[]
  accusations: Accusation[]
  busy: boolean
  onApprove: (submissionId: string) => Promise<void>
  onReject: (submissionId: string) => Promise<void>
  onUphold: (accusationId: string) => Promise<void>
  onDismiss: (accusationId: string) => Promise<void>
}

export function HostLiveDashboard({
  game,
  players,
  catalog,
  submissions,
  accusations,
  busy,
  onApprove,
  onReject,
  onUphold,
  onDismiss,
}: Props) {
  const { t, i18n } = useTranslation()
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : 'en'
  const catalogById = useMemo(
    () => new Map(catalog.map((mission) => [mission.id, mission])),
    [catalog],
  )
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players],
  )

  const pendingSubmissions = useMemo(
    () =>
      submissions
        .filter((submission) => submission.status === 'pending')
        .sort((a, b) => a.id.localeCompare(b.id)),
    [submissions],
  )

  const pendingAccusations = useMemo(
    () =>
      accusations
        .filter((accusation) => accusation.status === 'pending')
        .sort((a, b) => a.id.localeCompare(b.id)),
    [accusations],
  )

  const rankedPlayers = useMemo(
    () => [...players].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname)),
    [players],
  )

  return (
    <section className="flex max-w-md flex-col gap-5">
      <div>
        <p className="text-sm text-[var(--muted)]">{t('host.play.intro')}</p>
        <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          {t('host.play.phaseLabel')} · {game.phase}
          {game.paused ? ` · ${t('host.play.paused')}` : ''}
        </p>
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('host.play.scoresTitle', { count: rankedPlayers.length })}
        </p>
        {rankedPlayers.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t('host.play.scoresEmpty')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {rankedPlayers.map((player) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <AvatarBadge avatarId={player.avatarId} />
                  <span className="truncate text-sm text-[var(--ink)]">{player.nickname}</span>
                </div>
                <span className="shrink-0 text-sm font-semibold text-[var(--ink)]">
                  {t('host.play.scoreValue', { score: player.score })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('host.play.queueTitle', { count: pendingSubmissions.length })}
        </p>
        {pendingSubmissions.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t('host.play.queueEmpty')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {pendingSubmissions.map((submission) => {
              const seat = playersById.get(submission.playerId)
              const mission = catalogById.get(submission.missionId)
              return (
                <li
                  key={submission.id}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3"
                >
                  <p className="text-sm font-medium text-[var(--ink)]">
                    {seat?.nickname ?? submission.playerId}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {mission
                      ? `${t(`host.play.difficulty.${mission.difficulty}`)} · ${mission.points}`
                      : submission.missionId}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                    {mission
                      ? missionDescription(mission, locale)
                      : t('host.play.missionMissing')}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onApprove(submission.id)}
                      className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
                    >
                      {t('host.play.approve')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onReject(submission.id)}
                      className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60"
                    >
                      {t('host.play.reject')}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t('host.play.accusationQueueTitle', { count: pendingAccusations.length })}
        </p>
        {pendingAccusations.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">
            {t('host.play.accusationQueueEmpty')}
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {pendingAccusations.map((accusation) => {
              const accuser = playersById.get(accusation.accuserPlayerId)
              const accused = playersById.get(accusation.accusedPlayerId)
              const mission = catalogById.get(accusation.missionId)
              return (
                <li
                  key={accusation.id}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3"
                >
                  <p className="text-sm text-[var(--ink)]">
                    {t('host.play.accusationAccuser', {
                      name: accuser?.nickname ?? accusation.accuserPlayerId,
                    })}
                  </p>
                  <p className="mt-1 text-sm text-[var(--ink)]">
                    {t('host.play.accusationAccused', {
                      name: accused?.nickname ?? accusation.accusedPlayerId,
                    })}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {mission
                      ? `${t(`host.play.difficulty.${mission.difficulty}`)} · ${mission.points}`
                      : accusation.missionId}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                    {mission
                      ? missionDescription(mission, locale)
                      : t('host.play.missionMissing')}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onUphold(accusation.id)}
                      className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
                    >
                      {t('host.play.uphold')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onDismiss(accusation.id)}
                      className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60"
                    >
                      {t('host.play.dismiss')}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
