import { WelcomeForm } from "@/components/onboarding/welcome-form";
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isInviteRequiredFromClaims } from "@/lib/auth/routes";
import { createClient } from "@/lib/db/server";
import type { Messages } from "@/lib/i18n";

function asCurrency(value: string | null | undefined): Currency {
  return SUPPORTED_CURRENCIES.find((code) => code === value) ?? DEFAULT_CURRENCY;
}

/**
 * Pre-fills the welcome form from the profile (e.g. a name from Google), and
 * asks for an invite code only if the session says the user needs one.
 * Reads the session: render inside <Suspense>.
 */
export async function WelcomeFormLoader({ messages }: { messages: Messages["welcome"] }) {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, base_currency")
    .eq("user_id", user.id)
    .single();
  const { data: claimsData } = await supabase.auth.getClaims();
  const needsInviteCode = claimsData?.claims
    ? isInviteRequiredFromClaims(claimsData.claims)
    : false;

  return (
    <WelcomeForm
      messages={messages}
      defaultName={profile?.display_name ?? ""}
      defaultCurrency={asCurrency(profile?.base_currency)}
      needsInviteCode={needsInviteCode}
    />
  );
}
