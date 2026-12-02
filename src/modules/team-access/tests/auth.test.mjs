import test from "node:test";
import assert from "node:assert/strict";
import {
  signIn, requestPasswordReset, finishSignIn, confirmationProof, accessError, sameOriginPost,
} from "../lib/flow.ts";

function mockClient({ error = null, user = { id: "approved-id" }, access = true, accessError = null, recovery = false } = {}) {
  const calls = [];
  const operation = (name, data) => async (...args) => {
    calls.push([name, ...args]);
    return { data, error };
  };
  return {
    calls,
    auth: {
      signInWithPassword: operation("password"),
      signInWithPasskey: operation("passkey"),
      resetPasswordForEmail: operation("reset"),
      exchangeCodeForSession: operation("exchange", { redirectType: recovery ? "recovery" : null }),
      verifyOtp: operation("verify"),
      signOut: operation("sign-out"),
      async getUser() {
        calls.push(["user"]);
        return { data: { user }, error: null };
      },
    },
    async rpc(name) {
      calls.push(["rpc", name]);
      return { data: access, error: accessError };
    },
  };
}

test("password and passkey sign-in independently verify the user and team access", async () => {
  const password = { email: " chris@gsimport.co.th ", password: "test password with spaces " };
  const byPassword = mockClient();
  assert.equal(await signIn(byPassword, password), null);
  assert.deepEqual(byPassword.calls, [
    ["password", { email: password.email.trim(), password: password.password }],
    ["user"], ["rpc", "wine_can_read"],
  ]);
  const byPasskey = mockClient();
  assert.equal(await signIn(byPasskey, { passkey: true }), null);
  assert.deepEqual(byPasskey.calls, [["passkey"], ["user"], ["rpc", "wine_can_read"]]);

  const denied = mockClient({ access: false });
  assert.equal(await signIn(denied, password), "unapproved");
  assert.deepEqual(denied.calls.at(-1), ["sign-out", { scope: "local" }]);
  const anonymous = mockClient({ user: null });
  assert.equal(await signIn(anonymous, { passkey: true }), "unavailable");
  assert.ok(!anonymous.calls.some(([name]) => name === "rpc"));
});

test("failed credentials and passkey setup failures never reach membership checks", async () => {
  const invalid = mockClient({ error: { code: "invalid_credentials" } });
  assert.equal(await signIn(invalid, { email: "not-an-email", password: "test" }), "email");
  assert.deepEqual(invalid.calls, []);
  assert.equal(await signIn(invalid, { email: "a@example.com", password: "test" }), "invalid-credentials");
  assert.deepEqual(invalid.calls.map(([name]) => name), ["password"]);

  const disabled = mockClient({ error: { code: "passkey_disabled", status: 422 } });
  assert.equal(await signIn(disabled, { passkey: true }), "passkey-disabled");
  assert.deepEqual(disabled.calls, [["passkey"]]);
  const throttled = mockClient({ error: { status: 429 } });
  assert.equal(await signIn(throttled, { passkey: true }), "rate-limit");
});

test("password reset uses the fixed callback, handles rate limits, and does not disclose missing accounts", async () => {
  const origin = "https://hub.example";
  for (const error of [null, { code: "user_not_found" }]) {
    const client = mockClient({ error });
    assert.equal(await requestPasswordReset(client, " team@example.com ", origin), null);
    assert.deepEqual(client.calls, [["reset", "team@example.com", { redirectTo: origin + "/auth/callback" }]]);
    assert.equal(await requestPasswordReset(client, "bad-address", origin), "email");
    assert.equal(await requestPasswordReset(client, "team@example.com", "javascript:alert(1)"), "unavailable");
    assert.equal(client.calls.length, 1);
  }
  const throttled = mockClient({ error: { status: 429 } });
  assert.equal(await requestPasswordReset(throttled, "team@example.com", origin), "rate-limit");
});

test("verified invitations and recovery open account security after the team check", async () => {
  const token = "a".repeat(64);
  assert.equal(confirmationProof(token, "signup"), null);
  assert.equal(confirmationProof("invalid", "invite"), null);
  for (const type of ["email", "invite", "recovery"]) {
    const client = mockClient();
    const proof = confirmationProof(token, type);
    assert.deepEqual(proof, { token_hash: token, type });
    assert.equal(await finishSignIn(client, proof), type === "email" ? "/wine-database" : "/account/security");
    assert.deepEqual(client.calls, [["verify", proof], ["user"], ["rpc", "wine_can_read"]]);
  }
  assert.equal(await finishSignIn(mockClient({ recovery: true }), { code: "valid" }), "/account/security");
  assert.equal(await finishSignIn(mockClient({ access: false }), { code: "valid" }), "/sign-in?error=unapproved");
  assert.equal(await finishSignIn(mockClient({ accessError: { code: "rpc-error" } }), { code: "valid" }),
    "/sign-in?error=unavailable");
});

test("invalid proofs fail before access checks and callback destinations are fixed", async () => {
  const expired = mockClient({ error: { code: "otp_expired" } });
  assert.equal(await finishSignIn(expired, { code: "expired", next: "https://attacker.example" }),
    "/sign-in?error=expired");
  assert.deepEqual(expired.calls, [["exchange", "expired"]]);
  assert.equal(await finishSignIn(mockClient(), { code: "good", next: "//attacker.example" }), "/wine-database");
  const malformed = mockClient();
  assert.equal(await finishSignIn(malformed, { code: "" }), "/sign-in?error=expired");
  assert.deepEqual(malformed.calls, []);
});

test("confirmation POSTs require the app origin and error query strings are allowlisted", () => {
  const target = "https://hub.example/auth/verify";
  const post = headers => new Request(target, { method: "POST", headers });
  assert.equal(sameOriginPost(post({ origin: "https://hub.example", "sec-fetch-site": "same-origin" })), true);
  assert.equal(sameOriginPost(post({ origin: "https://attacker.example" })), false);
  assert.equal(sameOriginPost(post({})), false);
  assert.equal(sameOriginPost(post({ origin: "https://hub.example", "sec-fetch-site": "cross-site" })), false);
  assert.equal(accessError("unapproved"), "unapproved");
  assert.equal(accessError("<script>alert(1)</script>"), null);
  assert.equal(accessError(["expired"]), null);
});
