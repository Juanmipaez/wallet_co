// Default locale. Every other catalog must have exactly these keys (see ../index.ts).
export const esCO = {
  app: {
    description: "Tus finanzas personales: cuentas, tarjetas y presupuesto, como en tu banco.",
  },
  nav: {
    label: "Navegación principal",
    home: "Inicio",
    accounts: "Cuentas",
    budget: "Presupuesto",
    activity: "Movimientos",
    settings: "Ajustes",
  },
  placeholder: {
    comingSoon: "Esta sección llega en {milestone}.",
  },
  settings: {
    signOut: "Cerrar sesión",
    signedInAs: "Sesión iniciada como {email}",
  },
  login: {
    title: "Entra a {app}",
    subtitle: "Tus finanzas, como en tu banco.",
    google: "Continuar con Google",
    or: "o",
    emailLabel: "Correo electrónico",
    emailPlaceholder: "tu@correo.com",
    sendCode: "Enviar código",
    sending: "Enviando…",
    codeTitle: "Revisa tu correo",
    codeSent: "Enviamos un código de 6 dígitos a {email}.",
    codeLabel: "Código de 6 dígitos",
    verify: "Entrar",
    verifying: "Entrando…",
    changeEmail: "Cambiar correo",
    resend: "Reenviar código",
    resendIn: "Reenviar en {seconds} s",
    resent: "Te enviamos un código nuevo.",
    errors: {
      invalidEmail: "Revisa el correo: no parece válido.",
      invalidCode: "El código tiene 6 dígitos.",
      wrongCode: "El código no es correcto o ya venció. Pide uno nuevo.",
      tooManyRequests: "Demasiados intentos. Espera un minuto y vuelve a intentar.",
      linkInvalid: "El enlace no es válido o ya venció. Pide un código nuevo.",
      googleUnavailable: "No pudimos conectar con Google. Intenta con tu correo.",
      generic: "Algo salió mal. Intenta de nuevo.",
    },
  },
  home: {
    greeting: "Hola, {name}",
    greetingNoName: "Hola",
  },
} as const;
