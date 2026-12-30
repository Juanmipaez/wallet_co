"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import {
  sendEmailCode,
  signInWithGoogle,
  verifyEmailCode,
} from "@/app/(auth)/login/actions";
import { GoogleIcon } from "@/components/auth/google-icon";
import { LoginFeedback } from "@/components/auth/login-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { parseLoginErrorParam, type LoginErrorKey } from "@/lib/auth/errors";
import { ACCOUNT_DELETED_PARAM } from "@/lib/auth/routes";
import { format, type Messages } from "@/lib/i18n";

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

type Step = { name: "email" } | { name: "code"; email: string };

export function LoginForm({ messages: m }: { messages: Messages["login"] }) {
  const searchParams = useSearchParams();
  const next = searchParams.get("next");

  const [step, setStep] = useState<Step>({ name: "email" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<LoginErrorKey | null>(() =>
    parseLoginErrorParam(searchParams.get("error")),
  );
  // After account deletion (#78) the login page confirms it until the next step.
  const [notice, setNotice] = useState<string | null>(() =>
    searchParams.get(ACCOUNT_DELETED_PARAM) === "1" ? m.accountDeleted : null,
  );
  const [resendIn, setResendIn] = useState(0);
  const [isPending, startTransition] = useTransition();

  // Countdown for "Resend code".
  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  function requestCode(target: string, isResend: boolean) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await sendEmailCode(target);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setStep({ name: "code", email: result.data.email });
      setCode("");
      setResendIn(RESEND_SECONDS);
      if (isResend) setNotice(m.resent);
    });
  }

  function submitCode(value: string, target: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // On success the action redirects, so a result only comes back on error.
      const result = await verifyEmailCode({ email: target, code: value, next });
      if (!result.ok) {
        setError(result.error);
        setCode("");
      }
    });
  }

  function continueWithGoogle() {
    setError(null);
    startTransition(async () => {
      const result = await signInWithGoogle(next);
      if (!result.ok) setError(result.error);
    });
  }

  const errorText = error ? m.errors[error] : null;

  if (step.name === "code") {
    return (
      <div
        key="code"
        className="flex flex-col gap-6 duration-300 animate-in fade-in motion-reduce:animate-none"
      >
        <div className="text-center">
          <h2 className="font-heading text-lg font-medium">{m.codeTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {format(m.codeSent, { email: step.email })}
          </p>
        </div>

        <form
          className="flex flex-col items-center gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitCode(code, step.email);
          }}
        >
          <Label htmlFor="code" className="sr-only">
            {m.codeLabel}
          </Label>
          <InputOTP
            id="code"
            maxLength={CODE_LENGTH}
            value={code}
            onChange={setCode}
            onComplete={(value: string) => submitCode(value, step.email)}
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="^[0-9]+$"
            autoFocus
            disabled={isPending}
            aria-invalid={Boolean(error)}
            aria-describedby={errorText ? "login-error" : undefined}
          >
            <InputOTPGroup>
              {Array.from({ length: CODE_LENGTH }, (_, index) => (
                <InputOTPSlot key={index} index={index} className="size-12 text-xl" />
              ))}
            </InputOTPGroup>
          </InputOTP>

          <LoginFeedback errorText={errorText} notice={notice} />

          <Button
            type="submit"
            className="h-11 w-full"
            disabled={isPending || code.length !== CODE_LENGTH}
          >
            {isPending ? m.verifying : m.verify}
          </Button>
        </form>

        <div className="flex items-center justify-between">
          <Button
            variant="link"
            className="h-11 px-0"
            onClick={() => {
              setStep({ name: "email" });
              setError(null);
              setNotice(null);
            }}
          >
            {m.changeEmail}
          </Button>
          <Button
            variant="link"
            className="h-11 px-0"
            disabled={isPending || resendIn > 0}
            onClick={() => requestCode(step.email, true)}
          >
            {resendIn > 0 ? format(m.resendIn, { seconds: resendIn }) : m.resend}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      key="email"
      className="flex flex-col gap-6 duration-300 animate-in fade-in motion-reduce:animate-none"
    >
      <Button
        variant="outline"
        className="h-11 w-full gap-2"
        disabled={isPending}
        onClick={continueWithGoogle}
      >
        <GoogleIcon className="size-5" />
        {m.google}
      </Button>

      <div className="flex items-center gap-3 text-xs text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" />
        {m.or}
        <span className="h-px flex-1 bg-border" />
      </div>

      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          requestCode(email, false);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{m.emailLabel}</Label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={m.emailPlaceholder}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11 text-base"
            aria-invalid={Boolean(error)}
            aria-describedby={errorText ? "login-error" : undefined}
            required
          />
        </div>

        <LoginFeedback errorText={errorText} notice={notice} />

        <Button
          type="submit"
          className="h-11 w-full"
          disabled={isPending || email.trim() === ""}
        >
          {isPending ? m.sending : m.sendCode}
        </Button>
      </form>
    </div>
  );
}
