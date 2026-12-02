"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n/provider";
import { browserSupportsPasskeys, DATABASE_PATH, requestPasswordReset, signIn, type AccessError } from "../lib/flow";
import { accessMessages } from "../lib/messages";

export function SignInForm({ initialError, recovery }: { initialError: AccessError | null; recovery: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const [error, setError] = useState<AccessError | null>(initialError);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function complete(action: "password" | "passkey" | "recovery", form?: FormData) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (action === "passkey" && !browserSupportsPasskeys()) {
        setError("passkey-unavailable");
        return;
      }
      const client = createClient();
      const email = String(form?.get("email") ?? "");
      const result = action === "recovery"
        ? await requestPasswordReset(client, email, window.location.origin)
        : await signIn(client, action === "passkey" ? { passkey: true } :
          { email, password: String(form?.get("password") ?? "") });
      if (result) setError(result);
      else if (action === "recovery") setSent(true);
      else window.location.replace(DATABASE_PATH);
    } catch {
      setError("unavailable");
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void complete(recovery ? "recovery" : "password", new FormData(event.currentTarget));
  }

  return (
    <main id="main-content" className="workspace-main access-main">
      <section className="access-card" aria-labelledby={`${id}-title`}>
        <h1 id={`${id}-title`}>{t(recovery ? "Reset password" : "Sign in to GS Hub")}</h1>
        <form method="post" className="access-form" onSubmit={submit}>
          <label className="access-field">
            {t("Email address")}
            <input type="email" name="email" autoComplete={recovery ? "email" : "username"}
              inputMode="email" maxLength={254} required disabled={pending || sent}
              aria-invalid={error === "email"} />
          </label>
          {!recovery && <label className="access-field">
            {t("Password")}
            <input type="password" name="password" autoComplete="current-password" required disabled={pending} />
          </label>}
          {error && <p className="access-message access-error" role="alert">{t(accessMessages[error])}</p>}
          {sent && <p className="access-message" role="status">
            {t("If the address has an account, you’ll receive a password reset link.")}
          </p>}
          {!sent && <button className="button button-primary access-submit" type="submit" disabled={pending}>
            {t(recovery ? "Send reset link" : "Sign in")}
          </button>}
        </form>
        {recovery ? <Link className="access-text-link" href="/sign-in">{t("Back to sign in")}</Link> : <>
          <button className="button access-passkey" type="button" disabled={pending}
            onClick={() => void complete("passkey")}>{t("Sign in with a passkey")}</button>
          <Link className="access-text-link" href="/sign-in?mode=reset">{t("Forgot password?")}</Link>
        </>}
      </section>
    </main>
  );
}
