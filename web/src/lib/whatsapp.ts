import { absoluteUrl } from "@/lib/config/site";
import { toWhatsappNumber } from "@/lib/admin/guestMessage";
import type { BookingRow, EnquiryRow } from "@/lib/data/types";

/*
 * ============================================================================
 * WhatsApp alerts to the lodge
 * ============================================================================
 * Sends a short WhatsApp message to the lodge's own phone whenever a booking
 * request or an enquiry arrives, and lets staff push the current backlog from
 * the admin page. It runs alongside the email alerts, not instead of them.
 *
 * Which phone receives them is one setting, WHATSAPP_ALERTS_TO, so moving from
 * the test number to the lodge's official one is a config change, not a code
 * change.
 *
 * Two ways to send, picked with WHATSAPP_PROVIDER:
 *
 *   callmebot  Free and set up in minutes, which suits testing on a personal
 *              phone. CallMeBot only allows personal use, so it is not the
 *              long-term answer for a business number.
 *
 *   meta       Meta's official WhatsApp Cloud API. Needs a Meta developer app,
 *              a sending number and an approved message template (see
 *              .env.local.example). This is the route for the lodge's number.
 *
 * What goes in a message is deliberately thin: first name and initial, dates,
 * party size, package, and a link to /admin. Guest emails, phone numbers and
 * free-text messages stay in the admin page, because these alerts pass through
 * a third party and sit on a phone's lock screen.
 * ============================================================================
 */

export type WhatsAppProvider = "callmebot" | "meta";

export interface WhatsAppAlert {
  /** One line, e.g. "New booking request". */
  title: string;
  /** Short detail lines. Never guest contact details. */
  lines: string[];
}

export interface WhatsAppResult {
  sent: boolean;
  /** Staff-facing reason when nothing was sent. Null on success. */
  reason: string | null;
}

export interface WhatsAppHealth {
  configured: boolean;
  provider: WhatsAppProvider | null;
  /** Receiving number in readable form, e.g. "+267 72 109 942". */
  toDisplay: string | null;
  /** What is missing, in a sentence staff can act on. Null when configured. */
  problem: string | null;
}

// ----------------------------------------------------------------------------
// Configuration
// ----------------------------------------------------------------------------

function provider(): WhatsAppProvider | null {
  const value = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase();
  if (value === "callmebot" || value === "meta") return value;
  return null;
}

/** Digits-only international number, e.g. "26772109942". */
function recipient(): string | null {
  return toWhatsappNumber(process.env.WHATSAPP_ALERTS_TO?.trim() || null);
}

function displayNumber(digits: string): string {
  // Botswana mobiles are +267 then 8 digits; group them the way people write them.
  if (digits.startsWith("267") && digits.length === 11) {
    return `+267 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }
  return `+${digits}`;
}

function missingSettings(): string[] {
  const missing: string[] = [];
  const p = provider();
  if (!p) missing.push('WHATSAPP_PROVIDER ("callmebot" or "meta")');
  if (!recipient()) missing.push("WHATSAPP_ALERTS_TO");
  if (p === "callmebot" && !process.env.CALLMEBOT_API_KEY?.trim()) {
    missing.push("CALLMEBOT_API_KEY");
  }
  if (p === "meta") {
    if (!process.env.WHATSAPP_CLOUD_TOKEN?.trim()) missing.push("WHATSAPP_CLOUD_TOKEN");
    if (!process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim()) {
      missing.push("WHATSAPP_CLOUD_PHONE_NUMBER_ID");
    }
    if (!process.env.WHATSAPP_CLOUD_TEMPLATE?.trim()) missing.push("WHATSAPP_CLOUD_TEMPLATE");
  }
  return missing;
}

/** Whether WhatsApp alerts can be sent, for the admin page. */
export function whatsappHealth(): WhatsAppHealth {
  const to = recipient();
  const missing = missingSettings();
  return {
    configured: missing.length === 0,
    provider: provider(),
    toDisplay: to ? displayNumber(to) : null,
    problem: missing.length ? `Set ${missing.join(", ")} to turn on WhatsApp alerts.` : null,
  };
}

// ----------------------------------------------------------------------------
// Message content
// ----------------------------------------------------------------------------

function formatDate(value: string): string {
  return new Date(value.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round(
    (Date.parse(checkOut + "T00:00:00Z") - Date.parse(checkIn + "T00:00:00Z")) / 86_400_000
  );
}

/** "Jane S." from first and last name. */
function shortName(first: string, last?: string | null): string {
  const initial = last?.trim().charAt(0);
  return initial ? `${first.trim()} ${initial.toUpperCase()}.` : first.trim();
}

export function bookingAlert(
  booking: Pick<
    BookingRow,
    "id" | "first_name" | "last_name" | "check_in" | "check_out" | "guests" | "created_at"
  >,
  packageName?: string | null,
  title = "New booking request"
): WhatsAppAlert {
  const nights = nightsBetween(booking.check_in, booking.check_out);
  return {
    title,
    lines: [
      `Guest: ${shortName(booking.first_name, booking.last_name)}`,
      `Stay: ${formatDate(booking.check_in)} to ${formatDate(booking.check_out)} (${nights} night${nights === 1 ? "" : "s"})`,
      `Guests: ${booking.guests}`,
      ...(packageName ? [`Package: ${packageName}`] : []),
      `Received: ${formatDate(booking.created_at)}`,
      `Ref: ${booking.id.slice(0, 8)}`,
    ],
  };
}

/**
 * Enquiry alert.
 *
 * The enquiry route stores the form's structured answers as "Package: …",
 * "Guests: …", "Preferred arrival: …" lines ahead of the guest's free text.
 * Only those structured lines are forwarded; the free text is not.
 */
export function enquiryAlert(
  enquiry: Pick<EnquiryRow, "id" | "name" | "message" | "created_at">,
  title = "New enquiry"
): WhatsAppAlert {
  const [first, ...rest] = enquiry.name.trim().split(/\s+/);
  const structured = enquiry.message
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^(Package|Guests|Preferred arrival|Preferred departure):/.test(line));
  return {
    title,
    lines: [
      `From: ${shortName(first ?? enquiry.name, rest.join(" "))}`,
      ...structured,
      `Received: ${formatDate(enquiry.created_at)}`,
      `Ref: ${enquiry.id.slice(0, 8)}`,
    ],
  };
}

const ADMIN_LINE = () => `Respond at ${absoluteUrl("/admin")}`;

/** Multi-line form, for providers that accept free text. */
function asText(alert: WhatsAppAlert): string {
  return [`*${alert.title}*`, ...alert.lines].join("\n");
}

/**
 * Single-line form, for a Meta template parameter.
 *
 * Meta rejects template parameters containing newlines, tabs or runs of four
 * or more spaces, so everything is flattened onto one line.
 */
function asTemplateParam(alert: WhatsAppAlert): string {
  return `${alert.title}: ${alert.lines.join("; ")}`
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {4,}/g, "   ")
    .slice(0, 900);
}

// ----------------------------------------------------------------------------
// Transports
// ----------------------------------------------------------------------------

const TIMEOUT_MS = 10_000;

async function sendCallMeBot(to: string, text: string): Promise<WhatsAppResult> {
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.searchParams.set("phone", `+${to}`);
  url.searchParams.set("text", text);
  url.searchParams.set("apikey", process.env.CALLMEBOT_API_KEY!.trim());

  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const body = await res.text();
  // CallMeBot answers with an HTML page either way, so read the visible words.
  // Success says the message was queued; failures say why (bad API key, etc.).
  const words = body
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const queued = /queued/i.test(words);
  if (!res.ok || (!queued && /error|invalid|not\s+allowed|blocked|wait/i.test(words))) {
    const snippet = words.slice(0, 200);
    return { sent: false, reason: `CallMeBot refused the message (HTTP ${res.status}): ${snippet}` };
  }
  return { sent: true, reason: null };
}

async function sendMetaTemplate(to: string, param: string): Promise<WhatsAppResult> {
  const version = process.env.WHATSAPP_CLOUD_API_VERSION?.trim() || "v23.0";
  const phoneNumberId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID!.trim();

  const res = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN!.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: process.env.WHATSAPP_CLOUD_TEMPLATE!.trim(),
        language: { code: process.env.WHATSAPP_CLOUD_TEMPLATE_LANG?.trim() || "en" },
        components: [{ type: "body", parameters: [{ type: "text", text: param }] }],
      },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });

  if (!res.ok) {
    const detail = await res
      .json()
      .then((j: { error?: { message?: string } }) => j.error?.message)
      .catch(() => null);
    return {
      sent: false,
      reason: `WhatsApp Cloud API refused the message (HTTP ${res.status})${detail ? `: ${detail}` : ""}`,
    };
  }
  return { sent: true, reason: null };
}

/** Never throws: an alert failing must not fail the booking it reports. */
async function deliver(to: string, p: WhatsAppProvider, alert: WhatsAppAlert): Promise<WhatsAppResult> {
  try {
    return p === "callmebot"
      ? await sendCallMeBot(to, `${asText(alert)}\n\n${ADMIN_LINE()}`)
      : await sendMetaTemplate(to, asTemplateParam(alert));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { sent: false, reason: `Could not reach the WhatsApp service: ${message}` };
  }
}

// ----------------------------------------------------------------------------
// Public API
// ----------------------------------------------------------------------------

/** Sends one alert. Quietly skips (with a log line) when not configured. */
export async function sendWhatsAppAlert(alert: WhatsAppAlert): Promise<WhatsAppResult> {
  const health = whatsappHealth();
  const to = recipient();
  if (!health.configured || !to || !health.provider) {
    console.warn(`WhatsApp alert skipped: ${health.problem}`);
    return { sent: false, reason: health.problem };
  }
  const result = await deliver(to, health.provider, alert);
  if (!result.sent) console.error(`WhatsApp alert failed: ${result.reason}`);
  return result;
}

export interface DigestResult {
  /** Alerts delivered. */
  delivered: number;
  /** Alerts attempted. */
  total: number;
  /** First failure, if any. */
  reason: string | null;
}

/**
 * Sends several alerts, e.g. the backlog from the admin page.
 *
 * CallMeBot gets one combined message per ~1,200 characters, since it is meant
 * for a handful of messages rather than a burst. Meta gets one template
 * message per alert, because a template carries a single short parameter.
 */
export async function sendWhatsAppDigest(
  heading: string,
  alerts: WhatsAppAlert[]
): Promise<DigestResult> {
  const health = whatsappHealth();
  const to = recipient();
  if (!health.configured || !to || !health.provider) {
    return { delivered: 0, total: alerts.length, reason: health.problem };
  }
  if (alerts.length === 0) return { delivered: 0, total: 0, reason: null };

  if (health.provider === "meta") {
    let delivered = 0;
    let reason: string | null = null;
    for (const alert of alerts) {
      const result = await deliver(to, "meta", alert);
      if (result.sent) delivered += 1;
      else reason ??= result.reason;
    }
    return { delivered, total: alerts.length, reason };
  }

  // CallMeBot: pack alerts into as few messages as fit.
  const blocks = alerts.map(asText);
  const chunks: string[][] = [[]];
  let size = 0;
  for (const block of blocks) {
    if (size + block.length > 1200 && chunks[chunks.length - 1].length > 0) {
      chunks.push([]);
      size = 0;
    }
    chunks[chunks.length - 1].push(block);
    size += block.length + 2;
  }

  let delivered = 0;
  let reason: string | null = null;
  for (let i = 0; i < chunks.length; i += 1) {
    const part = chunks.length > 1 ? ` (${i + 1}/${chunks.length})` : "";
    const text = [`*${heading}${part}*`, ...chunks[i], ADMIN_LINE()].join("\n\n");
    try {
      const result = await sendCallMeBot(to, text);
      if (result.sent) delivered += chunks[i].length;
      else reason ??= result.reason;
    } catch (err) {
      reason ??= `Could not reach the WhatsApp service: ${err instanceof Error ? err.message : String(err)}`;
    }
    // A short gap between parts, so they arrive in order and do not look like a burst.
    if (i < chunks.length - 1) await new Promise((r) => setTimeout(r, 2000));
  }
  return { delivered, total: alerts.length, reason };
}
