import { SignOutButton } from "@/components/auth/sign-out-button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { format, type Messages } from "@/lib/i18n";

/** Who is signed in, plus sign-out. Reads the session: render inside <Suspense>. */
export async function AccountSection({ messages: m }: { messages: Messages["settings"] }) {
  const user = await getCurrentUser();

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border p-4">
      {user.email ? (
        <p className="text-sm text-muted-foreground">
          {format(m.signedInAs, { email: user.email })}
        </p>
      ) : null}
      <SignOutButton label={m.signOut} />
    </section>
  );
}
