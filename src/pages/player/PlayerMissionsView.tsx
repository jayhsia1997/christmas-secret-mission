import { useTranslation } from 'react-i18next'
import { missionDescription } from '../../domain/missionBank/missionDescription'
import type { GameMission } from '../../domain/game/types'
import type { CatalogMission } from '../../firebase/missions/mapMission'
import type { AppLocale } from '../../i18n/resolveLocale'
import { isAppLocale } from '../../i18n/resolveLocale'

type Props = {
  missions: GameMission[]
  catalog: CatalogMission[]
}

const DIFFICULTY_ORDER = ['Easy', 'Medium', 'Hard'] as const

export function PlayerMissionsView({ missions, catalog }: Props) {
  const { t, i18n } = useTranslation()
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : 'en'

  const orderedMissions = [...missions].sort(
    (a, b) =>
      DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty),
  )

  const orderedCatalog = [...catalog].sort((a, b) => {
    const byDifficulty =
      DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)
    if (byDifficulty !== 0) {
      return byDifficulty
    }
    return a.id.localeCompare(b.id)
  })

  return (
    <section className="flex max-w-md flex-col gap-5">
      <p className="text-sm text-[var(--muted)]">{t('player.play.intro')}</p>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">{t('player.play.missionsTitle')}</p>
        {orderedMissions.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t('player.play.missionsLoading')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {orderedMissions.map((mission) => (
              <li
                key={mission.id}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3"
              >
                <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
                  {t(`player.play.difficulty.${mission.difficulty}`)} · {mission.points}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                  {missionDescription(mission, locale)}
                </p>
                {mission.voided ? (
                  <p className="mt-2 text-xs text-red-300">{t('player.play.voided')}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">{t('player.play.catalogTitle')}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">{t('player.play.catalogHint')}</p>
        {orderedCatalog.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t('player.play.catalogLoading')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {orderedCatalog.map((mission) => (
              <li
                key={mission.id}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"
              >
                <span className="text-xs text-[var(--muted)]">
                  {t(`player.play.difficulty.${mission.difficulty}`)}
                </span>
                <p className="mt-1 leading-relaxed">{missionDescription(mission, locale)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
