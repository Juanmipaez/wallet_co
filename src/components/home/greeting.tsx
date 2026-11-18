import { SignOutButton } from "@/components/auth/sign-out-button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { format, getMessages } from "@/lib/i18n";

/** Greets the signed-in user by name. Reads the session: render inside <Suspense>. */
export async function Greeting() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  // RLS returns only this user's row (created by the signup trigger).
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, locale")
    .eq("user_id", user.id)
    .single();

  const m = getMessages(profile?.locale).home;
  const name = profile?.display_name ?? user.email;

  return (
    <div className="flex flex-col items-center gap-6 duration-300 animate-in fade-in motion-reduce:animate-none">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        {name ? format(m.greeting, { name }) : m.greetingNoName}
      </h1>
      <SignOutButton label={m.signOut} />
    </div>
  );
}
