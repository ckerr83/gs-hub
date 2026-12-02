import type { SupabaseClient } from "@supabase/supabase-js";

export const SIGN_IN_PATH = "/sign-in";
export const DATABASE_PATH = "/wine-database";
export const SECURITY_PATH = "/account/security";

const authErrors = [
  "email", "invalid-credentials", "rate-limit", "expired", "unapproved",
  "unavailable", "reset-failed", "email-disabled", "passkey-unavailable",
  "passkey-disabled", "passkey-failed", "password-weak", "password-unchanged",
  "password-reauth", "password-update-failed",
] as const;
export type AccessError = typeof authErrors[number];
type ProviderError = { code?: string; status?: number };

export function accessError(value: unknown): AccessError | null {
  return typeof value === "string" && authErrors.includes(value as AccessError)
    ? (value as AccessError) : null;
}

export function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function providerError(error: ProviderError, fallback: AccessError): AccessError {
  if (error.status === 429 || ["over_email_send_rate_limit", "over_request_rate_limit"].includes(error.code ?? "")) {
    return "rate-limit";
  }
  if (error.code === "email_provider_disabled") return "email-disabled";
  if (error.code === "passkey_disabled") return "passkey-disabled";
  if (error.status && error.status >= 500) return "unavailable";
  return fallback;
}

async function checkTeamAccess(client: SupabaseClient): Promise<AccessError | null> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return "unavailable";
  const access = await client.rpc("wine_can_read");
  if (access.error) return "unavailable";
  return access.data === true ? null : "unapproved";
}

export async function signIn(
  client: SupabaseClient,
  credentials: { email: string; password: string } | { passkey: true },
): Promise<AccessError | null> {
  try {
    if ("email" in credentials) {
      const email = credentials.email.trim();
      if (!validEmail(email)) return "email";
      if (!credentials.password) return "invalid-credentials";
      const { error } = await client.auth.signInWithPassword({ email, password: credentials.password });
      if (error) return providerError(error, "invalid-credentials");
    } else {
      const { error } = await client.auth.signInWithPasskey();
      if (error) return providerError(error, "passkey-failed");
    }
    const access = await checkTeamAccess(client);
    if (access) await client.auth.signOut({ scope: "local" });
    return access;
  } catch {
    return "unavailable";
  }
}

export async function requestPasswordReset(
  client: SupabaseClient, email: string, origin: string,
): Promise<AccessError | null> {
  const address = email.trim();
  if (!validEmail(address)) return "email";
  try {
    const callback = new URL("/auth/callback", origin);
    if (!["http:", "https:"].includes(callback.protocol)) return "unavailable";
    const { error } = await client.auth.resetPasswordForEmail(address, { redirectTo: callback.toString() });
    // Keep the success response generic for existing and unknown accounts.
    return error && error.code !== "user_not_found" ? providerError(error, "reset-failed") : null;
  } catch {
    return "unavailable";
  }
}

export function passwordUpdateError(error: ProviderError): AccessError {
  if (error.code === "weak_password") return "password-weak";
  if (error.code === "same_password") return "password-unchanged";
  if (["reauthentication_needed", "session_not_found"].includes(error.code ?? "")) return "password-reauth";
  return providerError(error, "password-update-failed");
}

export function browserSupportsPasskeys() {
  return window.isSecureContext && typeof PublicKeyCredential !== "undefined" && !!navigator.credentials;
}

export function passkeyRegistrationError(error: ProviderError) {
  return providerError(error, "passkey-failed");
}

export type SignInProof =
  { code: string } | { token_hash: string; type: "email" | "invite" | "recovery" };

export function confirmationProof(token: unknown, type: unknown): SignInProof | null {
  return typeof token === "string" &&
    /^[a-zA-Z0-9_-]{20,512}$/.test(token) &&
    (type === "email" || type === "invite" || type === "recovery")
    ? { token_hash: token, type } : null;
}

// Destinations are fixed. Query parameters cannot choose a redirect URL.
export async function finishSignIn(client: SupabaseClient, proof: SignInProof): Promise<string> {
  const fail = (error: AccessError) => `${SIGN_IN_PATH}?error=${error}`;
  if ("code" in proof ? !proof.code || proof.code.length > 2048 : !confirmationProof(proof.token_hash, proof.type)) {
    return fail("expired");
  }
  try {
    const verification = "code" in proof
      ? await client.auth.exchangeCodeForSession(proof.code) : await client.auth.verifyOtp(proof);
    if (verification.error) return fail("expired");
    const access = await checkTeamAccess(client);
    if (access) return fail(access);
    // The PKCE SDK sets redirectType from its stored recovery verifier.
    const recovered = verification.data && "redirectType" in verification.data &&
      verification.data.redirectType === "recovery";
    const setup = "type" in proof && (proof.type === "recovery" || proof.type === "invite");
    return recovered || setup ? SECURITY_PATH : DATABASE_PATH;
  } catch {
    return fail("unavailable");
  }
}

export function sameOriginPost(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin &&
    request.headers.get("sec-fetch-site") !== "cross-site";
}
