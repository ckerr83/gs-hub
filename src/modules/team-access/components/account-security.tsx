"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n/provider";
import { browserSupportsPasskeys, DATABASE_PATH, passkeyRegistrationError, passwordUpdateError } from "../lib/flow";
import { accessMessages } from "../lib/messages";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

type Message = { text: TranslationKey; error?: boolean };

export function AccountSecurity() {
  const { t } = useI18n();
  const [pending, setPending] = useState<"password" | "passkey" | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<Message | null>(null);
  const [passkeyMessage, setPasskeyMessage] = useState<Message | null>(null);

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (password !== data.get("confirmation")) {
      setPasswordMessage({ text: "The passwords do not match.", error: true });
      return;
    }
    setPending("password");
    setPasswordMessage(null);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) setPasswordMessage({ text: accessMessages[passwordUpdateError(error)], error: true });
      else {
        form.reset();
        setPasswordMessage({ text: "Password saved." });
      }
    } catch {
      setPasswordMessage({ text: accessMessages["password-update-failed"], error: true });
    } finally {
      setPending(null);
    }
  }

  async function addPasskey() {
    if (pending) return;
    if (!browserSupportsPasskeys()) {
      setPasskeyMessage({ text: accessMessages["passkey-unavailable"], error: true });
      return;
    }
    setPending("passkey");
    setPasskeyMessage(null);
    try {
      const { error } = await createClient().auth.registerPasskey();
      setPasskeyMessage(error
        ? { text: accessMessages[passkeyRegistrationError(error)], error: true }
        : { text: "Passkey added. You can use it the next time you sign in." });
    } catch {
      setPasskeyMessage({ text: accessMessages["passkey-failed"], error: true });
    } finally {
      setPending(null);
    }
  }

  function feedback(message: Message | null) {
    if (!message) return null;
    return <p className={`access-message${message.error ? " access-error" : ""}`}
      role={message.error ? "alert" : "status"}>{t(message.text)}</p>;
  }

  return <main id="main-content" className="workspace-main access-main">
    <section className="access-card">
      <h1>{t("Account security")}</h1>
      <form method="post" className="access-form" onSubmit={savePassword}>
        <label className="access-field">
          {t("New password")}
          <input name="password" type="password" autoComplete="new-password" required disabled={!!pending} />
        </label>
        <label className="access-field">
          {t("Confirm new password")}
          <input name="confirmation" type="password" autoComplete="new-password" required disabled={!!pending} />
        </label>
        {feedback(passwordMessage)}
        <button type="submit" className="button button-primary access-submit" disabled={!!pending}>
          {t("Save password")}
        </button>
      </form>
      <div className="access-passkey-section">
        <h2>{t("Passkeys")}</h2>
        <p className="access-help">{t("Use your device or password manager to sign in with a passkey.")}</p>
        {feedback(passkeyMessage)}
        <button type="button" className="button access-passkey" onClick={() => void addPasskey()} disabled={!!pending}>
          {t("Add a passkey")}
        </button>
      </div>
      <Link className="access-text-link" href={DATABASE_PATH}>{t("Back to wine database")}</Link>
    </section>
  </main>;
}
