import type { EnquiryRow } from "@/lib/data/types";

/** Longest reply accepted. Long links are cut short by some mail apps. */
export const MAX_REPLY_LENGTH = 3000;
/** Longest stretch of the guest's message quoted back, for the same reason. */
const MAX_QUOTE_LENGTH = 1500;

type QuotedEnquiry = Pick<EnquiryRow, "name" | "message" | "created_at">;

export const ENQUIRY_REPLY_SUBJECT = "Re: Your enquiry to Xhabe Safari Lodge";

/** The reply with the guest's original enquiry quoted underneath it. */
export function replyWithQuote(reply: string, enquiry: QuotedEnquiry): string {
  const date = new Date(enquiry.created_at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Gaborone",
  });
  const original = enquiry.message.trim();
  const shown =
    original.length > MAX_QUOTE_LENGTH
      ? `${original.slice(0, MAX_QUOTE_LENGTH).trimEnd()}...`
      : original;
  const quote = shown
    .split(/\r?\n/)
    .map((line) => `> ${line}`.trimEnd())
    .join("\n");

  return `${reply.trim()}\n\nOn ${date}, ${enquiry.name} wrote:\n${quote}`;
}
