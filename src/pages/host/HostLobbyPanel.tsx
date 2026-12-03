import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import { buildJoinUrl } from "../../domain/game/gameCode";
import type { Game, Player } from "../../domain/game/types";

const PREVIEW_CHIP_LIMIT = 8;

type Props = {
  game: Game;
  players: Player[];
  busy?: boolean;
  onKick: (playerId: string) => Promise<void>;
  onReissue: (playerId: string) => Promise<void>;
  onStart: () => Promise<void>;
};

export function HostLobbyPanel({ game, players, busy, onKick, onReissue, onStart }: Props) {
  const { t } = useTranslation();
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
    <section className="flex flex-col gap-6 pb-24">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
            {t("host.lobby.phaseEyebrow")}
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[var(--on-surface)]">
            {t("host.lobby.heading")}
          </h2>
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.lobby.intro")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
          {t("host.lobby.waitingBadge")}
        </span>
      </header>

      <article className="flex flex-col items-center gap-4 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4 text-center">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-[var(--on-surface-variant)]">{t("host.lobby.scanHint")}</span>
          <span className="font-[family-name:var(--font-mono)] text-[22px] font-semibold tracking-[0.08em] text-[var(--primary)] tabular-nums">
            {game.gameCode}
          </span>
        </div>

        <div className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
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
          {copied ? t("host.lobby.copied") : t("host.lobby.copyLink")}
        </button>
        <p className="break-all text-xs text-[var(--on-surface-variant)]">{joinUrl}</p>
      </article>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold text-[var(--on-surface)]">{t("host.lobby.rulesTitle")}</h3>
        <article className="flex flex-col gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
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

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[var(--on-surface)]">
            {t("host.lobby.playersTitle", { count: players.length })}
          </h3>
          {players.length > 0 ? (
            <button
              type="button"
              onClick={() => setManagingRoster((current) => !current)}
              className="text-xs font-semibold text-[var(--primary)]"
            >
              {managingRoster ? t("host.lobby.doneManaging") : t("host.lobby.manageRoster")}
            </button>
          ) : null}
        </div>

        {players.length === 0 ? (
          <p className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4 text-sm text-[var(--on-surface-variant)]">
            {t("host.lobby.waiting")}
          </p>
        ) : managingRoster ? (
          <ul className="flex flex-col gap-3">
            {players.map((player) => (
              <li
                key={player.id}
                className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3"
              >
                <div className="flex items-center gap-3">
                  <AvatarBadge avatarId={player.avatarId} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-[var(--on-surface)]">{player.nickname}</p>
                    <p className="text-xs text-[var(--on-surface-variant)]">
                      {player.uid === null ? t("host.lobby.reissueOpen") : t("host.lobby.bound")}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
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
          <div className="flex flex-wrap gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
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
          <p className="text-sm text-[var(--error)]" role="alert">
            {actionError}
          </p>
        ) : null}
      </section>

      <div className="fixed bottom-0 left-0 right-0 z-10 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3">
        <div className="mx-auto flex w-full max-w-md flex-col gap-2">
          <button
            type="button"
            disabled={busy || players.length === 0}
            onClick={() => {
              setActionError(null);
              void onStart().catch((error: unknown) => {
                setActionError(error instanceof Error ? error.message : String(error));
              });
            }}
            className="inline-flex w-full items-center justify-center rounded bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-50"
          >
            {busy ? t("host.lobby.starting") : t("host.lobby.start")}
          </button>
          {players.length === 0 ? (
            <p className="text-center text-xs text-[var(--on-surface-variant)]">{t("host.lobby.startHint")}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
