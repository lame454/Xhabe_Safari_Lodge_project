/*
 * ============================================================================
 * Website form emails to the lodge inbox, through Web3Forms
 * ============================================================================
 * Booking requests, enquiries and the admin backlog digest are emailed to the
 * lodge through Web3Forms (web3forms.com). The site never sends mail as the
 * lodge itself, so it needs neither the lodge's mailbox password nor access to
 * the DNS for its domain.
 *
 * How it works:
 *   - Which inbox receives the emails is decided by the access key, not by the
 *     code. A key is created at web3forms.com by entering the receiving address,
 *     and the key is then emailed to that address.
 *   - The guest's email goes in the `email` field, which Web3Forms uses as the
 *     Reply-To. Pressing Reply in the lodge inbox therefore answers the guest.
 *   - Nothing is emailed to the guest. Guest confirmations are a later stage.
 *
 * BROWSER ONLY. On the free plan Web3Forms must be called from the visitor's
 * browser. Calls from a server need a paid plan and an IP safelist, and are
 * otherwise refused with a 403. So this module is imported by client
 * components only, and must never be called from a route handler.
 *
 * The access key is public by design (it is sent from the browser anyway).
 * NEXT_PUBLIC_ values are fixed at build time, so changing the key in the
 * hosting settings needs a redeploy.
 *
 * Free plan: 250 submissions a month. Past that, Web3Forms stops accepting
 * submissions until the next month. Each booking, enquiry or backlog digest is
 * one submission.
 * ============================================================================
 */

const ENDPOINT = "https://api.web3forms.com/submit";

const ACCESS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY?.trim() ?? "";

/** Give up after this long, so a slow response never holds a guest on the form. */
const TIMEOUT_MS = 10_000;

export function isWeb3FormsConfigured(): boolean {
  return ACCESS_KEY.length > 0;
}

export interface LodgeEmail {
  /** Email subject. Kept to one line. */
  subject: string;
  /**
   * Address the lodge's reply should go to. For a booking or enquiry this is
   * the guest's email, so pressing Reply answers them directly.
   */
  replyTo: string;
  /**
   * Readable label to value, e.g. { "Check-in": "16 December 2026" }.
   * Web3Forms prints every field into the email as-is. Empty values are left
   * out so the email only shows what was actually filled in.
   */
  fields: Record<string, string | number | null | undefined>;
}

export interface LodgeEmailResult {
  sent: boolean;
  /** Why it was not sent, for logs and staff. Null when it went through. */
  reason: string | null;
}

/** Web3Forms answers with either { success, body: { message } } or, on a 429, { success, message }. */
interface Web3FormsResponse {
  success?: boolean;
  message?: string;
  body?: { message?: string };
}

/**
 * Emails one message to the lodge inbox.
 *
 * Never throws. Callers use it after the booking or enquiry is already saved,
 * so a failure here must not stop the guest from reaching the success page.
 */
export async function sendToLodgeInbox(message: LodgeEmail): Promise<LodgeEmailResult> {
  if (!ACCESS_KEY) {
    return { sent: false, reason: "NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY is not set." };
  }

  const fields = Object.fromEntries(
    Object.entries(message.fields)
      .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== "")
      .map(([label, value]) => [label, String(value)])
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: ACCESS_KEY,
        subject: oneLine(message.subject),
        email: message.replyTo,
        // Web3Forms' spam honeypot. A real submission leaves it unticked.
        botcheck: false,
        ...fields,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as Web3FormsResponse | null;
    if (res.ok && data?.success) return { sent: true, reason: null };

    return {
      sent: false,
      reason: data?.body?.message ?? data?.message ?? `Web3Forms answered with HTTP ${res.status}.`,
    };
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "AbortError";
    return {
      sent: false,
      reason: timedOut ? "Web3Forms did not answer in time." : "Could not reach Web3Forms.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Subjects are a single header line, so strip line breaks and cap the length. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, 150);
}

/** "16 December 2026" from "2026-12-16". Shared by the forms and the admin digest. */
export function formatEmailDate(isoDate: string | null | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate ?? "";
  return new Date(isoDate + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * The short reference shown to guests and staff: the first 8 characters of
 * the booking or enquiry id, upper-cased (e.g. "3F2A9C1B"). The success page,
 * the lodge email and the admin page all use this, so they match.
 */
export function shortReference(id: string | null | undefined): string {
  return (id ?? "").replace(/-/g, "").slice(0, 8).toUpperCase();
}
