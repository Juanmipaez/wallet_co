import { expect, type APIRequestContext } from "@playwright/test";

/** Local Supabase catches every auth email here (`supabase status` → MAILPIT_URL). */
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type SearchResult = { messages: { ID: string }[] };
type Message = { Text: string; HTML: string };

/**
 * Waits for the sign-in email sent to `email` and returns its 6-digit code.
 * Each test run uses a new address, so the first match is the right one.
 */
export async function readSignInCode(request: APIRequestContext, email: string): Promise<string> {
  let messageId: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await request.get(`${MAILPIT_URL}/api/v1/search`, {
          params: { query: `to:"${email}"`, limit: 1 },
        });
        const body = (await response.json()) as SearchResult;
        messageId = body.messages[0]?.ID;
        return messageId;
      },
      { message: `no sign-in email for ${email} in Mailpit (is \`supabase start\` running?)` },
    )
    .toBeTruthy();

  const response = await request.get(`${MAILPIT_URL}/api/v1/message/${messageId}`);
  const message = (await response.json()) as Message;
  // Strip tags first so colors like #171717 in style attributes can't match.
  const text = message.Text || message.HTML.replace(/<[^>]*>/g, " ");
  const code = /\b(\d{6})\b/.exec(text)?.[1];
  if (!code) throw new Error(`no 6-digit code in the email to ${email}`);
  return code;
}
