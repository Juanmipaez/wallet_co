import type { Messages } from "@/lib/i18n";

export const en = {
  app: {
    description: "Your personal finances: accounts, cards and budget, just like your bank.",
  },
  nav: {
    label: "Main navigation",
    home: "Home",
    accounts: "Accounts",
    budget: "Budget",
    activity: "Activity",
    settings: "Settings",
  },
  placeholder: {
    comingSoon: "This section arrives in {milestone}.",
  },
  settings: {
    signOut: "Sign out",
    signedInAs: "Signed in as {email}",
  },
  login: {
    title: "Sign in to {app}",
    subtitle: "Your finances, just like your bank.",
    google: "Continue with Google",
    or: "or",
    emailLabel: "Email",
    emailPlaceholder: "you@email.com",
    sendCode: "Send code",
    sending: "Sending…",
    codeTitle: "Check your email",
    codeSent: "We sent a 6-digit code to {email}.",
    codeLabel: "6-digit code",
    verify: "Sign in",
    verifying: "Signing in…",
    changeEmail: "Change email",
    resend: "Resend code",
    resendIn: "Resend in {seconds} s",
    resent: "We sent you a new code.",
    errors: {
      invalidEmail: "Check the email: it doesn't look valid.",
      invalidCode: "The code has 6 digits.",
      wrongCode: "The code is wrong or expired. Ask for a new one.",
      tooManyRequests: "Too many attempts. Wait a minute and try again.",
      linkInvalid: "The link is invalid or expired. Ask for a new code.",
      googleUnavailable: "We couldn't connect to Google. Try with your email.",
      generic: "Something went wrong. Try again.",
    },
  },
  welcome: {
    title: "Welcome to {app}",
    subtitle: "Two quick details and we're ready.",
    nameLabel: "What's your name?",
    namePlaceholder: "Your name",
    currencyLabel: "Main currency",
    currencyHint: "Your net worth and budget are shown in this currency.",
    currencies: {
      COP: "Colombian peso",
      USD: "US dollar",
      EUR: "Euro",
    },
    submit: "Continue",
    saving: "Saving…",
    errors: {
      invalidName: "Enter your name (50 characters max).",
      generic: "We couldn't save. Try again.",
    },
  },
  home: {
    greeting: "Hi, {name}",
    greetingNoName: "Hi",
  },
} satisfies Messages;
