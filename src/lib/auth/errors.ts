import type { Messages } from "@/lib/i18n";

export type LoginErrorKey = keyof Messages["login"]["errors"];

/** Maps a Supabase Auth error code to a message key the login form can show. */
export function loginErrorFromCode(code: string | undefined): LoginErrorKey {
  switch (code) {
    case "otp_expired":
    case "invalid_credentials":
      return "wrongCode";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "tooManyRequests";
    case "email_address_invalid":
      return "invalidEmail";
    case "flow_state_expired":
    case "flow_state_not_found":
    case "bad_code_verifier":
    case "bad_oauth_state":
    case "bad_oauth_callback":
      return "linkInvalid";
    case "provider_disabled":
    case "oauth_provider_not_supported":
      return "googleUnavailable";
    default:
      return "generic";
  }
}

const LOGIN_ERROR_KEYS: readonly LoginErrorKey[] = [
  "invalidEmail",
  "invalidCode",
  "wrongCode",
  "tooManyRequests",
  "linkInvalid",
  "googleUnavailable",
  "generic",
];

/** Reads `?error=` on /login; anything unexpected is ignored. */
export function parseLoginErrorParam(value: string | null): LoginErrorKey | null {
  return LOGIN_ERROR_KEYS.find((key) => key === value) ?? null;
}
