import { describe, expect, it } from "vitest";

import { loginErrorFromCode, parseLoginErrorParam } from "@/lib/auth/errors";
import { isOnboardedFromClaims, resolveRouteAccess } from "@/lib/auth/routes";
import { codeSchema, emailSchema, safeRedirectPath } from "@/lib/auth/schemas";

describe("emailSchema", () => {
  it("trims and lowercases a valid email", () => {
    expect(emailSchema.parse("  Ana@Example.COM ")).toBe("ana@example.com");
  });

  it.each(["", "ana", "ana@", "@example.com", "ana example@x.com"])(
    "rejects %j",
    (value) => {
      expect(emailSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("codeSchema", () => {
  it("accepts exactly 6 digits", () => {
    expect(codeSchema.parse(" 012345 ")).toBe("012345");
  });

  it.each(["12345", "1234567", "12a456", "", "12 456"])("rejects %j", (value) => {
    expect(codeSchema.safeParse(value).success).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["/accounts", "/accounts"],
    ["/accounts?tab=cards", "/accounts?tab=cards"],
    [null, "/"],
    [undefined, "/"],
    ["", "/"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["/login", "/"],
    ["/login?next=/x", "/"],
    ["/auth/callback", "/"],
  ])("%j → %j", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe("loginErrorFromCode", () => {
  it.each([
    ["otp_expired", "wrongCode"],
    ["over_email_send_rate_limit", "tooManyRequests"],
    ["over_request_rate_limit", "tooManyRequests"],
    ["email_address_invalid", "invalidEmail"],
    ["flow_state_expired", "linkInvalid"],
    ["bad_oauth_state", "linkInvalid"],
    ["provider_disabled", "googleUnavailable"],
    ["something_new", "generic"],
    [undefined, "generic"],
  ] as const)("%s → %s", (code, key) => {
    expect(loginErrorFromCode(code)).toBe(key);
  });
});

describe("parseLoginErrorParam", () => {
  it("accepts known keys and ignores anything else", () => {
    expect(parseLoginErrorParam("linkInvalid")).toBe("linkInvalid");
    expect(parseLoginErrorParam("<script>")).toBeNull();
    expect(parseLoginErrorParam(null)).toBeNull();
  });
});

const SIGNED_OUT = { isSignedIn: false } as const;
const NEW_USER = { isSignedIn: true, isOnboarded: false } as const;
const ONBOARDED = { isSignedIn: true, isOnboarded: true } as const;

describe("resolveRouteAccess", () => {
  it("sends signed-out users to /login and remembers the destination", () => {
    expect(resolveRouteAccess("/accounts", "?tab=cards", SIGNED_OUT)).toEqual({
      action: "redirect",
      to: "/login?next=%2Faccounts%3Ftab%3Dcards",
    });
  });

  it("sends signed-out users from / to plain /login", () => {
    expect(resolveRouteAccess("/", "", SIGNED_OUT)).toEqual({
      action: "redirect",
      to: "/login",
    });
  });

  it("lets the cron routes through without a session (they check CRON_SECRET)", () => {
    expect(resolveRouteAccess("/api/cron/fx", "", SIGNED_OUT)).toEqual({ action: "allow" });
    expect(resolveRouteAccess("/api/cronjob", "", SIGNED_OUT)).toEqual({
      action: "redirect",
      to: "/login?next=%2Fapi%2Fcronjob",
    });
  });

  it("lets signed-out users open /login and the auth handlers", () => {
    expect(resolveRouteAccess("/login", "", SIGNED_OUT)).toEqual({ action: "allow" });
    expect(resolveRouteAccess("/auth/callback", "?code=x", SIGNED_OUT)).toEqual({
      action: "allow",
    });
    expect(resolveRouteAccess("/auth/confirm", "", SIGNED_OUT)).toEqual({
      action: "allow",
    });
  });

  it("lets everyone open the privacy policy and terms, in both languages", () => {
    for (const session of [SIGNED_OUT, NEW_USER, ONBOARDED]) {
      for (const path of ["/privacy", "/privacy/en", "/terms", "/terms/en"]) {
        expect(resolveRouteAccess(path, "", session)).toEqual({ action: "allow" });
      }
    }
  });

  it("doesn't let signed-out users open /welcome", () => {
    expect(resolveRouteAccess("/welcome", "", SIGNED_OUT)).toEqual({
      action: "redirect",
      to: "/login?next=%2Fwelcome",
    });
  });

  it("doesn't treat look-alike paths as public", () => {
    expect(resolveRouteAccess("/login-help", "", SIGNED_OUT).action).toBe("redirect");
    expect(resolveRouteAccess("/authors", "", SIGNED_OUT).action).toBe("redirect");
    expect(resolveRouteAccess("/privacy-settings", "", SIGNED_OUT).action).toBe("redirect");
    expect(resolveRouteAccess("/termsx", "", SIGNED_OUT).action).toBe("redirect");
  });

  it("sends new users to /welcome from anywhere in the app", () => {
    for (const path of ["/", "/accounts", "/settings", "/login"]) {
      expect(resolveRouteAccess(path, "", NEW_USER)).toEqual({
        action: "redirect",
        to: "/welcome",
      });
    }
  });

  it("lets new users open /welcome and the auth handlers", () => {
    expect(resolveRouteAccess("/welcome", "", NEW_USER)).toEqual({ action: "allow" });
    expect(resolveRouteAccess("/auth/callback", "?code=x", NEW_USER)).toEqual({
      action: "allow",
    });
  });

  it("sends onboarded users away from /login and /welcome", () => {
    for (const path of ["/login", "/welcome"]) {
      expect(resolveRouteAccess(path, "", ONBOARDED)).toEqual({
        action: "redirect",
        to: "/",
      });
    }
  });

  it("lets onboarded users open the first-accounts step after the welcome screen (#74)", () => {
    expect(resolveRouteAccess("/welcome/accounts", "", ONBOARDED)).toEqual({ action: "allow" });
  });

  it("keeps new users on /welcome until the welcome step is done", () => {
    expect(resolveRouteAccess("/welcome/accounts", "", NEW_USER)).toEqual({
      action: "redirect",
      to: "/welcome",
    });
  });

  it("lets onboarded users open app routes", () => {
    expect(resolveRouteAccess("/", "", ONBOARDED)).toEqual({ action: "allow" });
    expect(resolveRouteAccess("/accounts", "", ONBOARDED)).toEqual({ action: "allow" });
  });
});

describe("isOnboardedFromClaims", () => {
  it("is true only when user_metadata.onboarded is exactly true", () => {
    expect(isOnboardedFromClaims({ user_metadata: { onboarded: true } })).toBe(true);
    expect(isOnboardedFromClaims({ user_metadata: { onboarded: "true" } })).toBe(false);
    expect(isOnboardedFromClaims({ user_metadata: {} })).toBe(false);
    expect(isOnboardedFromClaims({ user_metadata: null })).toBe(false);
    expect(isOnboardedFromClaims({})).toBe(false);
  });
});
