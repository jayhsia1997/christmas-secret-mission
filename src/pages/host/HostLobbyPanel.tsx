import QRCode from "qrcode";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import { buildJoinUrl } from "../../domain/game/gameCode";
import type { Game, Player } from "../../domain/game/types";
import { entryCard, entryHint, entryLabelSm, entryPrimaryButton } from "../player/entryStyles";

const PREVIEW_CHIP_LIMIT = 8;

type Props = {
  game: Game;
  players: Player[];
  busy?: boolean;
  onSignOut?: () => void;
  onOpenHistory?: () => void;
  onRequestCancel?: () => void;
  onKick: (playerId: string) => Promise<void>;
  onReissue: (playerId: string) => Promise<void>;
  onStart: () => Promise<void>;
};

export function HostLobbyPanel({
  game,
  players,
  busy,
  onSignOut,
  onOpenHistory,
  onRequestCancel,
  onKick,
  onReissue,
  onStart,
}: Props) {
  const { t } = useTranslation();
  const playersHeadingId = useId();
  const joinUrl = buildJoinUrl(window.location.origin, game.gameCode);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [managingRoster, setManagingRoster] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const styles = getComputedStyle(document.documentElement);
    const dark = styles.getPropertyValue("--primary").trim() || "#14532d";
    const light = styles.getPropertyValue("--surface-container-lowest").trim() || "#ffffff";
    void QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: { dark, light },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setQrError(error instanceof Error ? error.message : String(error));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  async function copyJoinLink() {
    await navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="flex flex-col gap-5 pb-36">
      <header className="host-phase-status">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={`${entryLabelSm} text-[var(--on-primary)]/85`}>{t("host.lobby.phaseEyebrow")}</span>
          <h1 className="player-entry__headline text-[var(--on-primary)]">{t("host.lobby.heading")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
            {t("host.lobby.waitingBadge")}
          </span>
          {onOpenHistory ? (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={t("host.history.openButton")}
              className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
            >
              <Icon name="history" className="text-[16px]" />
              <span className="hidden sm:inline">{t("host.history.openButton")}</span>
            </button>
          ) : null}
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={t("host.auth.signOut")}
              className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
            >
              <Icon name="logout" className="text-[16px]" />
              <span className="hidden sm:inline">{t("host.auth.signOut")}</span>
            </button>
          ) : null}
        </div>
      </header>

      <p className="player-entry__intro">{t("host.lobby.intro")}</p>

      <div className="grid gap-5 lg:grid-cols-2">
        <article className={`${entryCard} items-center text-center`}>
          <div className="flex flex-col gap-1">
            <span className={entryHint}>{t("host.lobby.scanHint")}</span>
            <span className="font-[family-name:var(--font-mono)] text-[22px] font-semibold tracking-[0.08em] text-[var(--primary)] tabular-nums">
              {game.gameCode}
            </span>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={t("host.lobby.qrAlt", { code: game.gameCode })} className="h-52 w-52" />
            ) : qrError ? (
              <p className="text-sm text-[var(--error)]" role="alert">
                {qrError}
              </p>
            ) : (
              <p className="text-sm text-[var(--on-surface-variant)]">{t("host.lobby.qrLoading")}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void copyJoinLink()}
            className="inline-flex w-full items-center justify-center gap-2 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 py-2.5 text-sm font-semibold text-[var(--on-surface)]"
          >
            <Icon name="content_copy" className="text-[18px]" />
            <span>{copied ? t("host.lobby.copied") : t("host.lobby.copyLink")}</span>
          </button>
          <p className="break-all text-xs text-[var(--on-surface-variant)]">{joinUrl}</p>
        </article>

        <section className="flex flex-col gap-2">
          <h2 className="player-entry__section-title">{t("host.lobby.rulesTitle")}</h2>
          <article className={entryCard}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--on-surface)]">{t("host.lobby.missionsPerPlayer")}</span>
              <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
                {t("host.lobby.missionsPerPlayerValue")}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
              <span className="text-sm text-[var(--on-surface)]">{t("host.lobby.missionPoints")}</span>
              <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--primary)]">
                {t("host.lobby.missionPointsValue")}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
              <span className="text-sm text-[var(--on-surface)]">{t("host.lobby.accusationRules")}</span>
              <span className="font-[family-name:var(--font-mono)] text-sm tabular-nums text-[var(--on-surface-variant)]">
                {t("host.lobby.accusationRulesValue", {
                  success: game.accusationSuccessPoints,
                  failure: game.accusationFailurePoints,
                  limit: game.accusationLimit,
                })}
              </span>
            </div>
          </article>
        </section>
      </div>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id={playersHeadingId} className="player-entry__section-title">
            {t("host.lobby.playersTitle", { count: players.length })}
          </h2>
          {players.length > 0 ? (
            <button
              type="button"
              onClick={() => setManagingRoster((current) => !current)}
              className={`border-0 bg-transparent p-0 ${entryLabelSm} text-[var(--primary)]`}
            >
              {managingRoster ? t("host.lobby.doneManaging") : t("host.lobby.manageRoster")}
            </button>
          ) : null}
        </div>

        {players.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4 text-sm text-[var(--on-surface-variant)]">
            {t("host.lobby.waiting")}
          </p>
        ) : managingRoster ? (
          <ul
            key="manage"
            aria-labelledby={playersHeadingId}
            className="host-lobby-roster m-0 flex list-none flex-col gap-3 p-0"
          >
            {players.map((player) => (
              <li key={player.id} className={`${entryCard} gap-3`}>
                <div className="flex items-center gap-3">
                  <PresetAvatar avatarId={player.avatarId} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-[var(--on-surface)]">{player.nickname}</p>
                    <p className="text-xs text-[var(--on-surface-variant)]">
                      {player.uid === null ? t("host.lobby.reissueOpen") : t("host.lobby.bound")}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || player.uid === null}
                    onClick={() => {
                      setActionError(null);
                      void onReissue(player.id).catch((error: unknown) => {
                        setActionError(error instanceof Error ? error.message : String(error));
                      });
                    }}
                    className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-sm text-[var(--on-surface)] disabled:opacity-50"
                  >
                    {t("host.lobby.reissue")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setActionError(null);
                      void onKick(player.id).catch((error: unknown) => {
                        setActionError(error instanceof Error ? error.message : String(error));
                      });
                    }}
                    className="rounded border border-[var(--error)]/40 bg-[var(--error-container)] px-3 py-2 text-sm text-[var(--on-error-container)] disabled:opacity-50"
                  >
                    {t("host.lobby.kick")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div
            key="preview"
            aria-labelledby={playersHeadingId}
            className="host-lobby-roster flex flex-wrap gap-2 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3"
          >
            {players.slice(0, PREVIEW_CHIP_LIMIT).map((player) => (
              <span
                key={player.id}
                className={
                  player.uid === null
                    ? "rounded-full bg-[var(--surface-container)] px-2.5 py-1 text-xs font-semibold text-[var(--on-surface-variant)]"
                    : "rounded-full bg-[var(--primary-container)] px-2.5 py-1 text-xs font-semibold text-[var(--on-primary-container)]"
                }
              >
                {player.nickname}
              </span>
            ))}
            {players.length > PREVIEW_CHIP_LIMIT ? (
              <span className="rounded-full bg-[var(--surface-container)] px-2.5 py-1 text-xs font-semibold text-[var(--on-surface-variant)]">
                {t("host.lobby.moreReady", { count: players.length - PREVIEW_CHIP_LIMIT })}
              </span>
            ) : null}
          </div>
        )}
        {actionError ? (
          <div
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-[14px] leading-[20px] text-[var(--on-error-container)]"
            role="alert"
          >
            <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
            <span>{actionError}</span>
          </div>
        ) : null}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-md flex-col gap-2 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={busy || players.length === 0}
          onClick={() => {
            setActionError(null);
            void onStart().catch((error: unknown) => {
              setActionError(error instanceof Error ? error.message : String(error));
            });
          }}
          className={entryPrimaryButton}
        >
          {busy ? (
            <Icon name="progress_activity" className="icon-spin text-[16px]" />
          ) : (
            <Icon name="play_arrow" className="text-[16px]" />
          )}
          <span>{busy ? t("host.lobby.starting") : t("host.lobby.start")}</span>
        </button>
        {players.length === 0 ? (
          <p className="text-center text-xs text-[var(--on-surface-variant)]">{t("host.lobby.startHint")}</p>
        ) : null}
        {onRequestCancel ? (
          <button
            type="button"
            disabled={busy}
            onClick={onRequestCancel}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--error)]/40 bg-[var(--surface-container-lowest)] px-4 py-2 text-[14px] leading-[18px] font-semibold text-[var(--error)] transition-colors duration-100 hover:bg-[var(--error-container)]/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="cancel" className="text-[16px]" />
            <span>{t("host.cancelGame")}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
