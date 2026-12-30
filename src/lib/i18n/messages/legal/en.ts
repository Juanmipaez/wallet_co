import type { Messages } from "@/lib/i18n";

// English translation of the privacy policy and terms (#77). The Spanish
// version (es-CO.ts) is the binding one: keep this in step with it.
export const legalEn = {
  back: "Back to {app}",
  switchLanguage: "Leer en español",
  translationNote:
    "This is an English translation for your convenience. The Spanish version is the binding one.",
  effective: "In effect since December 30, 2026.",
  privacyLink: "Privacy policy",
  termsLink: "Terms of use",
  loginNotice: "By continuing you accept the {terms} and the {privacy}.",
  privacy: {
    title: "Privacy policy",
    intro:
      "{app} is an app for keeping track of your personal finances. This policy explains what data of yours we process, what for, and what your rights are, under Colombian Law 1581 of 2012 (habeas data) and Decree 1377 of 2013, now part of Decree 1074 of 2015.",
    sections: [
      {
        title: "Who is responsible for your data",
        body: [
          "The party responsible for your personal data is {app}, based in Colombia.",
          "For any question or request about your data, reply to the email that brings your sign-in code: those replies reach us.",
        ],
      },
      {
        title: "What we collect",
        body: [
          [
            "Your email address, to create your account and send you the sign-in code.",
            "Your profile: your name (if you enter it), your main currency, your language and your time zone.",
            "The financial data you enter: accounts and products (name, type, currency, bank, rates and statement dates), transactions (amount, date, category and notes), installment purchases, categories, labels and budget.",
            "Technical data our providers log to run the service, such as the IP address and time of each request.",
          ],
        ],
      },
      {
        title: "What we never store",
        body: [
          [
            "Your bank usernames, passwords or credentials. {app} doesn't connect to your bank: you enter everything yourself.",
            "Full card numbers. The app doesn't ask for them; to tell a card apart, use the last 4 digits at most.",
            "We don't use third-party analytics or advertising: no third party receives your amounts, transactions or notes to analyze them.",
            "We only use the cookies needed to keep you signed in. We don't use tracking cookies.",
          ],
        ],
      },
      {
        title: "What we use it for",
        body: [
          [
            "To show you your balances, net worth, transactions and budget.",
            "To simulate your products (daily interest, card installment interest, the 4×1000 tax) so your balance in the app matches your bank's.",
            "To let you sign in and keep your account secure.",
            "To email you the sign-in code. We don't send you advertising.",
          ],
          "Your data is private: no other user can see it. We don't sell it, rent it or share it with anyone for commercial purposes.",
        ],
      },
      {
        title: "Where it's stored",
        body: [
          "We use these providers, which process data on our behalf as data processors:",
          [
            "Supabase: stores the database and handles sign-in. Its servers are in the United States (region us-east-1, Virginia).",
            "Vercel: hosts the app and handles each request, on servers mainly in the United States.",
            "Google (Gmail): sends the email with your sign-in code, so it receives your email address.",
          ],
        ],
      },
      {
        title: "International transfer",
        body: [
          "Because those servers are outside Colombia, your data is transferred to the United States. By accepting this policy you expressly authorize that transfer, which is made only to provide you the service and to providers with adequate security measures.",
          "Exchange rates are downloaded from public sources (datos.gov.co and Frankfurter). None of your data is sent to them.",
        ],
      },
      {
        title: "How we protect your data",
        body: [
          [
            "Every connection is encrypted (HTTPS).",
            "The database only lets each user read and change their own rows.",
            "You sign in with a one-time code sent to your email: we don't store passwords.",
          ],
          "No system is perfectly secure. If an incident affects your data, we'll let you know and report it to the Superintendence of Industry and Commerce (SIC), as the law requires.",
        ],
      },
      {
        title: "Your rights",
        body: [
          "As the owner of your data you have the right to:",
          [
            "Know, update and correct your data.",
            "Ask for proof of the authorization you gave us.",
            "Be told, on request, how we have used your data.",
            "Revoke your authorization and ask us to delete your data.",
            "Access your data free of charge.",
            "File complaints with the SIC about breaches of the law.",
          ],
        ],
      },
      {
        title: "How to exercise your rights",
        body: [
          "You can see and correct almost all your data right in the app. For anything else, reply from your account's email to the email with your sign-in code and tell us what you need.",
          "Queries (for example, what data we hold): we answer within 10 business days at most. If we need more time we'll tell you why, and answer within 5 more business days at most.",
          "Claims (correct, delete or revoke your authorization): we answer within 15 business days at most. If we need more time we'll tell you why, and answer within 8 more business days at most.",
          "Deleting your account permanently removes your profile and all your financial data. You can do it yourself in Settings › Delete account, or ask for it by replying to that same email.",
          "If you're not satisfied with our answer, you can go to the SIC.",
        ],
      },
      {
        title: "Minors",
        body: [
          "{app} is for people 18 and older. We don't knowingly collect data from minors.",
        ],
      },
      {
        title: "Authorization, duration and changes",
        body: [
          "By creating your account you authorize us to process your data under this policy. We keep it while you have your account; if you delete it, we erase it.",
          "If we change this policy in an important way, we'll let you know in the app or by email before the change applies.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of use",
    intro:
      "These terms are the rules for using {app}. By creating your account you accept them. Read them together with the {privacy}.",
    sections: [
      {
        title: "What {app} is",
        body: [
          "{app} is a personal tool for recording and simulating your finances. It isn't a bank or a financial institution: it doesn't move money, doesn't connect to your accounts and doesn't offer financial products.",
        ],
      },
      {
        title: "Your account",
        body: [
          [
            "You must be 18 or older.",
            "You're responsible for what you enter and for keeping access to your email safe, because it's how you get into your account.",
            "Don't enter bank usernames, passwords or full card numbers.",
          ],
        ],
      },
      {
        title: "The numbers are estimates",
        body: [
          "The interest, installments, 4×1000 tax and exchange rates the app shows are simulations based on what you enter and on public sources. They may differ from what your bank charges or pays. Your bank statement is what counts.",
          "{app} isn't financial, tax or legal advice.",
        ],
      },
      {
        title: "Acceptable use",
        body: [
          "Don't try to access other people's data, interfere with the service or use it for illegal activities.",
        ],
      },
      {
        title: "No warranty",
        body: [
          "{app} is free and offered as is. It may have errors, outages or changes. To the extent the law allows, we aren't liable for losses resulting from decisions based on the app: always check with your bank.",
        ],
      },
      {
        title: "Closing your account",
        body: [
          "You can stop using {app} and delete your account whenever you want, from Settings. We may suspend an account that breaks these terms. If we ever shut the service down, we'll give you reasonable notice.",
        ],
      },
      {
        title: "Governing law and changes",
        body: [
          "These terms are governed by the laws of Colombia. If we change them in an important way, we'll let you know in the app or by email before the change applies.",
          "Questions? Reply to the email with your sign-in code.",
        ],
      },
    ],
  },
} as const satisfies Messages["legal"];
