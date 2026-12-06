import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAppServices } from "../../app/services";
import { Icon } from "../../components/Icon";
import { entryCard, entryInput, entryLabel, entryLabelSm, entryPrimaryButton } from "../player/entryStyles";

type Props = {
  needEmailForLink: boolean;
  onCompleted?: () => void;
};

export function HostEmailLinkForm({ needEmailForLink, onCompleted }: Props) {
  const { t } = useTranslation();
  const { hostLive } = useAppServices();
  const [email, setEmail] = useState(() => hostLive?.readStoredEmailForSignIn() ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "completing">("idle");
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const busy = status === "sending" || status === "completing";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) {
      return;
    }
    setError(null);

    if (!hostLive) {
      setError(t("firebase.unconfigured"));
      return;
    }

    busyRef.current = true;
    try {
      if (needEmailForLink || hostLive.isEmailSignInLink()) {
        setStatus("completing");
        await hostLive.completeEmailSignInLink(email);
        window.history.replaceState({}, document.title, "/host");
        onCompleted?.();
        return;
      }

      setStatus("sending");
      await hostLive.sendEmailSignInLink(email);
      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      busyRef.current = false;
    }
  }

  return (
    <form className={entryCard} onSubmit={onSubmit}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-container)] text-[var(--on-primary-container)]">
          <Icon name={status === "sent" ? "mark_email_read" : "mail"} className="text-[20px]" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="player-entry__section-title">
              {needEmailForLink ? t("host.auth.confirmTitle") : t("host.auth.sendTitle")}
            </h2>
            <span
              className={`rounded-full bg-[var(--surface-container-low)] px-2 py-0.5 text-[var(--on-surface-variant)] ${entryLabelSm}`}
            >
              {t("host.auth.noPasswordBadge")}
            </span>
          </div>
          <p className="player-entry__intro">{needEmailForLink ? t("host.auth.confirmEmail") : t("host.auth.intro")}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="host-email" className={entryLabel}>
          {t("host.auth.emailLabel")}
        </label>
        <input
          id="host-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t("host.auth.emailPlaceholder")}
          required
          disabled={busy}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={`${entryInput} bg-[var(--surface-container-lowest)]`}
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--error)]/30 bg-[var(--error-container)] px-3 py-2.5 text-[14px] leading-[20px] text-[var(--on-error-container)]"
        >
          <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
          <span>{error}</span>
        </div>
      ) : null}

      {status === "sent" ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--primary)]/20 bg-[var(--primary-container)] px-3 py-2.5 text-[14px] leading-[20px] text-[var(--on-primary-container)]"
        >
          <Icon name="mark_email_read" className="mt-0.5 shrink-0 text-[18px]" />
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold">{t("host.auth.sentTitle")}</span>
            <span>{t("host.auth.linkSent")}</span>
          </div>
        </div>
      ) : null}

      <button type="submit" disabled={busy} className={entryPrimaryButton}>
        {busy ? <Icon name="progress_activity" className="icon-spin text-[18px]" /> : null}
        <span>
          {needEmailForLink
            ? status === "completing"
              ? t("host.auth.completing")
              : t("host.auth.completeSignIn")
            : status === "sending"
              ? t("host.auth.sending")
              : t("host.auth.sendLink")}
        </span>
      </button>

      <p className="player-entry__intro border-t border-[var(--outline-variant)] pt-3 text-[12px] leading-[18px]">
        {t("host.auth.returnHint")}
      </p>
    </form>
  );
}
