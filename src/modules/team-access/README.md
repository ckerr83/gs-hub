# Team access

GS Hub supports email and password at `/sign-in`, plus passkey sign-in for
accounts that have registered one. Signed-in team members can set or change
their password and add a passkey under **Account → Account security**.
**Forgot password?** sends a recovery link to an existing account. New team
members use their invitation to set their first password.

Successful sign-ins require a verified Supabase user and the existing
`wine_can_read` check. Wine API routes and private Storage also enforce their
own checks and row-level security. This flow uses the existing Supabase SSR
cookie handling and keeps the same Auth user IDs and team memberships.

## Supabase setup

1. In **Authentication → Sign In / Providers**, leave email authentication
   enabled and disable **Allow new users to sign up** for invite-only access.
2. In **Authentication → URL Configuration**, set **Site URL** to the HTTPS
   origin your team uses. Add its exact `/auth/callback` and `/auth/confirm`
   paths as Redirect URLs.
3. Under **Authentication → Passkeys**, enable Passkey authentication. Use
   `GS Hub` as the display name, the bare hostname of the stable GS Hub
   domain as the Relying Party ID, and the full HTTPS origin as the Relying
   Party Origin. Enroll passkeys on that domain, since changing the Relying
   Party ID requires users to re-enroll.
4. In **Authentication → Email Templates**, use
   [invitation.html](email-templates/invitation.html) for invitations and
   [recovery.html](email-templates/recovery.html) for password recovery. The
   recovery callback also accepts the provider's default PKCE recovery link
   in the browser that requested it. Verify that SMTP can deliver recovery
   and invitation emails to team members before relying on email recovery.
5. For a new team member, invite the existing or new Auth identity and
   approve it in the GS Hub team roster using the existing enrollment
   procedure. [approve-chris.sql](database/approve-chris.sql) applies only to
   the owner-approved first account. Existing approved members keep their
   current accounts.

While still signed in, existing team members can open **Account security** and
save a password. A signed-out member who has no password can use **Forgot
password?** to set one. Once a password works, add a passkey from the same
screen and verify both sign-in methods from a separate browser session.

Email token links open a confirmation page before a same-origin POST spends
the token. This allows email previews to open the link without using it.
Invitations and password recovery open Account security after verification.
Previously sent magic links still use the existing confirmation and callback
routes through their expiry.

References: [Supabase password authentication](https://supabase.com/docs/guides/auth/passwords),
[passkeys](https://supabase.com/docs/guides/auth/passkeys),
[redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls),
and [SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp).

## Verification

Run `npm run lint`, `npm test`, and `npm run build`. Auth tests cover both
credential paths, team membership, recovery, invalid proofs, and fixed redirects.
Hosted verification needs an approved test account, an allowed HTTPS origin,
and working email delivery.
