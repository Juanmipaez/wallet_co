/** Where the setup project saves the signed-in session (git-ignored). */
export const AUTH_FILE = "e2e/.auth/user.json";

/** The account the setup project creates; tests save into it. */
export const E2E_ACCOUNT = "Billetera e2e";

/** A second account, created after the first (so it isn't the default), for transfers. */
export const E2E_SECOND_ACCOUNT = "Bolsillo e2e";

/** The seed's invite code for local sign-ups (supabase/seed.sql, #76). */
export const DEV_INVITE_CODE = "WALLET-DEV";
