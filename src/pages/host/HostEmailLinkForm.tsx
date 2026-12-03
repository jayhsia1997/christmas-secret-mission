import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  completeHostEmailLinkSignIn,
  isHostEmailSignInLink,
  readEmailForSignIn,
  sendHostEmailLink,
} from "../../firebase/auth/emailLink";
import { firebaseInit } from "../../firebase/client";

type Props = {
  needEmailForLink: boolean;
};

export function HostEmailLinkForm({ needEmailForLink }: Props) {
  const { t } = useTranslation();
  const [email, setEmail] = useState(() => readEmailForSignIn() ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "completing">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!firebaseInit.ok) {
      setError(t("firebase.unconfigured"));
      return;
    }

    const { auth } = firebaseInit.clients;

    try {
      if (needEmailForLink || isHostEmailSignInLink(auth)) {
        setStatus("completing");
        await completeHostEmailLinkSignIn(auth, email);
        window.history.replaceState({}, document.title, "/host");
        return;
      }

      setStatus("sending");
      await sendHostEmailLink(auth, email);
      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <form className="flex max-w-md flex-col gap-4" onSubmit={onSubmit}>
      <div className="flex flex-col gap-2">
        <label htmlFor="host-email" className="text-sm font-semibold text-[var(--ink)]">
          {t("host.auth.emailLabel")}
        </label>
        <input
          id="host-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-3 text-base text-[var(--ink)] outline-none focus:border-[var(--focus)]"
        />
      </div>

      {error ? (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      {status === "sent" ? (
        <p className="text-sm text-[var(--muted)]" role="status">
          {t("host.auth.linkSent")}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "sending" || status === "completing"}
        className="rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)] disabled:opacity-60"
      >
        {needEmailForLink
          ? t("host.auth.completeSignIn")
          : status === "sending"
            ? t("host.auth.sending")
            : t("host.auth.sendLink")}
      </button>
    </form>
  );
}
