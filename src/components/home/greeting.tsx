import { getCurrentUser } from "@/lib/auth/current-user";
import { getProfilePrefs } from "@/lib/db/profile";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";

/** Greets the signed-in user by name. Reads the session: render inside <Suspense>. */
export async function Greeting() {
  // Both read once per request (React cache): HomeOverview needs them too.
  const [user, prefs, messages] = await Promise.all([
    getCurrentUser(),
    getProfilePrefs(),
    getLocaleMessages(),
  ]);
  const m = messages.home;
  const name = prefs.displayName ?? user.email;

  return (
    <h2 className="font-heading text-2xl font-semibold tracking-tight duration-300 animate-in fade-in motion-reduce:animate-none">
      {name ? format(m.greeting, { name }) : m.greetingNoName}
    </h2>
  );
}
