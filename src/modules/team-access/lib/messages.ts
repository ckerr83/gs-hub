import type { TranslationKey } from "@/lib/i18n/dictionaries";
import type { AccessError } from "./flow";

export const accessMessages: Record<AccessError, TranslationKey> = {
  email: "Enter a valid email address.",
  "invalid-credentials": "The email or password is incorrect.",
  "rate-limit": "Too many requests. Wait a minute before trying again.",
  expired: "This link is invalid or expired. Request a password reset or contact your administrator.",
  unapproved: "This account does not have team access. Contact your administrator or sign out to use another account.",
  unavailable: "Sign-in is unavailable. Please try again or contact your administrator.",
  "reset-failed": "The password reset email could not be requested. Try again or contact your administrator.",
  "email-disabled": "Email sign-in is disabled in Supabase. Ask an administrator to enable it.",
  "passkey-unavailable": "Passkeys aren’t supported in this browser or at this address.",
  "passkey-disabled": "Passkeys aren’t enabled for GS Hub yet.",
  "passkey-failed": "The passkey request could not be completed. Try again or use your password.",
  "password-weak": "The new password doesn’t meet the requirements. Try a longer, stronger password.",
  "password-unchanged": "Choose a password that differs from your current password.",
  "password-reauth": "Sign in again or request a password reset before changing your password.",
  "password-update-failed": "The password could not be saved. Try again.",
};
