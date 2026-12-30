// Privacy policy and terms of use (#77), part of the es-CO catalog.
// DRAFT: legal text pending the owner's review. This Spanish version is the
// binding one; en.ts is a translation and must keep the same structure.
//
// Placeholders: {app} app name, {privacy} / {terms} links to the other page.
// Contact channel: replying to the sign-in code email, which comes from the
// owner's Gmail (ADR 0006), so no address is written in the repo.
export const legalEsCO = {
  back: "Volver a {app}",
  switchLanguage: "Read in English",
  translationNote:
    "Hay una traducción al inglés para tu comodidad. Si hay diferencias, vale esta versión en español.",
  effective: "Vigente desde el 30 de diciembre de 2026.",
  privacyLink: "Política de privacidad",
  termsLink: "Términos de uso",
  loginNotice: "Al continuar aceptas los {terms} y la {privacy}.",
  privacy: {
    title: "Política de privacidad",
    intro:
      "{app} es una aplicación para llevar tus finanzas personales. Esta política explica qué datos tuyos tratamos, para qué y cuáles son tus derechos, según la Ley 1581 de 2012 (habeas data) y el Decreto 1377 de 2013, hoy compilado en el Decreto 1074 de 2015.",
    sections: [
      {
        title: "Responsable del tratamiento",
        body: [
          "El responsable de tus datos personales es {app}, con domicilio en Colombia.",
          "Para cualquier pregunta o solicitud sobre tus datos, responde al correo con el que te llega el código de acceso: esas respuestas nos llegan a nosotros.",
        ],
      },
      {
        title: "Qué datos recogemos",
        body: [
          [
            "Tu correo electrónico, para crear tu cuenta y enviarte el código de acceso.",
            "Tu perfil: tu nombre (si lo escribes), tu moneda principal, tu idioma y tu zona horaria.",
            "Los datos financieros que tú anotas: cuentas y productos (nombre, tipo, moneda, banco, tasas y fechas de corte), movimientos (monto, fecha, categoría y notas), compras a cuotas, categorías, etiquetas y presupuesto.",
            "Datos técnicos que nuestros proveedores registran para operar el servicio, como la dirección IP y la hora de cada solicitud.",
          ],
        ],
      },
      {
        title: "Qué nunca guardamos",
        body: [
          [
            "Usuarios, claves ni credenciales de tu banco. {app} no se conecta a tu banco: todo lo anotas tú.",
            "Números completos de tarjetas. La app no los pide; si quieres identificar una tarjeta, usa como máximo los últimos 4 dígitos.",
            "No usamos analítica ni publicidad de terceros: ningún tercero recibe tus montos, movimientos o notas para analizarlos.",
            "Solo usamos las cookies necesarias para mantener tu sesión abierta. No usamos cookies de rastreo.",
          ],
        ],
      },
      {
        title: "Para qué los usamos",
        body: [
          [
            "Para mostrarte tus saldos, tu patrimonio, tus movimientos y tu presupuesto.",
            "Para simular tus productos (intereses diarios, intereses de las cuotas de tus tarjetas, el 4×1000) y que tu saldo en la app coincida con el de tu banco.",
            "Para que inicies sesión y tu cuenta esté segura.",
            "Para enviarte por correo el código de acceso. No te enviamos publicidad.",
          ],
          "Tus datos son privados: ningún otro usuario puede verlos. No los vendemos, no los alquilamos y no los compartimos con nadie para fines comerciales.",
        ],
      },
      {
        title: "Dónde se guardan",
        body: [
          "Usamos estos proveedores, que tratan los datos por cuenta nuestra como encargados del tratamiento:",
          [
            "Supabase: guarda la base de datos y gestiona el inicio de sesión. Sus servidores están en Estados Unidos (región us-east-1, Virginia).",
            "Vercel: aloja la aplicación y procesa cada solicitud, en servidores ubicados principalmente en Estados Unidos.",
            "Google (Gmail): envía el correo con tu código de acceso, así que recibe tu dirección de correo.",
          ],
        ],
      },
      {
        title: "Transferencia internacional",
        body: [
          "Como esos servidores están fuera de Colombia, tus datos se transfieren y transmiten a Estados Unidos. Al aceptar esta política autorizas de forma expresa esa transferencia, que se hace solo para prestarte el servicio y a proveedores con medidas de seguridad adecuadas.",
          "Las tasas de cambio se descargan de fuentes públicas (datos.gov.co y Frankfurter). A ellas no se envía ningún dato tuyo.",
        ],
      },
      {
        title: "Cómo protegemos tus datos",
        body: [
          [
            "Todas las conexiones van cifradas (HTTPS).",
            "La base de datos solo deja que cada usuario lea y cambie sus propias filas.",
            "Entras con un código de un solo uso que llega a tu correo: no guardamos contraseñas.",
          ],
          "Ningún sistema es perfectamente seguro. Si ocurre un incidente que afecte tus datos, te avisaremos y lo informaremos a la Superintendencia de Industria y Comercio (SIC), como exige la ley.",
        ],
      },
      {
        title: "Tus derechos",
        body: [
          "Como titular de tus datos tienes derecho a:",
          [
            "Conocer, actualizar y corregir tus datos.",
            "Pedir prueba de la autorización que nos diste.",
            "Saber, si lo pides, qué uso le hemos dado a tus datos.",
            "Revocar tu autorización y pedir que borremos tus datos.",
            "Acceder a tus datos de forma gratuita.",
            "Presentar quejas ante la SIC por infracciones a la ley.",
          ],
        ],
      },
      {
        title: "Cómo ejercer tus derechos",
        body: [
          "Puedes ver y corregir casi todos tus datos directamente en la app. Para cualquier otra solicitud, responde desde el correo de tu cuenta al correo con tu código de acceso y cuéntanos qué necesitas.",
          "Consultas (por ejemplo, saber qué datos tenemos): te respondemos en máximo 10 días hábiles. Si necesitamos más tiempo te avisamos el motivo, y respondemos en máximo 5 días hábiles más.",
          "Reclamos (corregir, borrar o revocar la autorización): te respondemos en máximo 15 días hábiles. Si necesitamos más tiempo te avisamos el motivo, y respondemos en máximo 8 días hábiles más.",
          "Borrar tu cuenta elimina de forma definitiva tu perfil y todos tus datos financieros. Puedes hacerlo tú mismo en Ajustes › Eliminar cuenta, o pedirlo respondiendo a ese mismo correo.",
          "Si no quedas satisfecho con nuestra respuesta, puedes acudir a la SIC.",
        ],
      },
      {
        title: "Menores de edad",
        body: [
          "{app} es para mayores de 18 años. No recogemos a sabiendas datos de menores de edad.",
        ],
      },
      {
        title: "Autorización, vigencia y cambios",
        body: [
          "Al crear tu cuenta autorizas que tratemos tus datos según esta política. Los conservamos mientras tengas tu cuenta; si la borras, los eliminamos.",
          "Si cambiamos esta política de forma importante, te avisaremos en la app o por correo antes de que el cambio aplique.",
        ],
      },
    ],
  },
  terms: {
    title: "Términos de uso",
    intro:
      "Estos términos son las reglas para usar {app}. Al crear tu cuenta los aceptas. Léelos junto con la {privacy}.",
    sections: [
      {
        title: "Qué es {app}",
        body: [
          "{app} es una herramienta personal para anotar y simular tus finanzas. No es un banco ni una entidad financiera: no mueve dinero, no se conecta a tus cuentas y no ofrece productos financieros.",
        ],
      },
      {
        title: "Tu cuenta",
        body: [
          [
            "Debes ser mayor de 18 años.",
            "Eres responsable de lo que anotas y de cuidar el acceso a tu correo, porque con él se entra a tu cuenta.",
            "No anotes usuarios, claves ni números completos de tarjetas.",
          ],
        ],
      },
      {
        title: "Los cálculos son estimaciones",
        body: [
          "Los intereses, las cuotas, el 4×1000 y las tasas de cambio que muestra la app son simulaciones hechas con lo que tú anotas y con fuentes públicas. Pueden diferir de lo que cobra o paga tu banco. Lo que vale es el extracto de tu banco.",
          "{app} no es asesoría financiera, tributaria ni legal.",
        ],
      },
      {
        title: "Uso aceptable",
        body: [
          "No intentes acceder a datos de otras personas, interferir con el servicio ni usarlo para actividades ilegales.",
        ],
      },
      {
        title: "Sin garantías",
        body: [
          "{app} es gratuita y se ofrece tal como está. Puede tener errores, interrupciones o cambios. En la medida en que la ley lo permita, no respondemos por pérdidas que resulten de decisiones tomadas con base en la app: verifica siempre con tu banco.",
        ],
      },
      {
        title: "Cierre de la cuenta",
        body: [
          "Puedes dejar de usar {app} y borrar tu cuenta cuando quieras, desde Ajustes. Podemos suspender una cuenta que incumpla estos términos. Si algún día cerramos el servicio, te avisaremos con anticipación razonable.",
        ],
      },
      {
        title: "Ley aplicable y cambios",
        body: [
          "Estos términos se rigen por las leyes de Colombia. Si los cambiamos de forma importante, te avisaremos en la app o por correo antes de que el cambio aplique.",
          "¿Preguntas? Responde al correo con tu código de acceso.",
        ],
      },
    ],
  },
} as const;
