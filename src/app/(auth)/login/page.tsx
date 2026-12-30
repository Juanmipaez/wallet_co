import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { LegalText } from "@/components/legal/legal-text";
import { APP_NAME, DEFAULT_LOCALE } from "@/config/app";
import { format, getMessages } from "@/lib/i18n";

export default function LoginPage() {
  // Before sign-in there's no profile yet, so the default locale is used.
  const messages = getMessages(DEFAULT_LOCALE);
  const m = messages.login;

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {format(m.title, { app: APP_NAME })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{m.subtitle}</p>
        </div>
        {/* LoginForm reads ?next= and ?error=, which only exist at request time. */}
        <Suspense fallback={<div className="h-64" aria-hidden />}>
          <LoginForm messages={m} />
        </Suspense>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          <LegalText
            text={messages.legal.loginNotice}
            messages={messages.legal}
            locale={DEFAULT_LOCALE}
          />
        </p>
      </div>
    </main>
  );
}
