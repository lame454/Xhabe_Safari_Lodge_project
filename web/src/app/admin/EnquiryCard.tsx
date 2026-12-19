"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, MessageCircle, Reply } from "lucide-react";
import type { AdminEnquiry } from "@/lib/data/adminBookings";
import type { EnquiryReplyRow } from "@/lib/data/types";
import {
  claimTab,
  formatDateTime,
  gmailComposeHref,
  isMobileDevice,
  mailtoHref,
} from "@/lib/admin/compose";
import { ENQUIRY_REPLY_SUBJECT, MAX_REPLY_LENGTH, replyWithQuote } from "@/lib/admin/enquiryReply";
import { shortReference } from "@/lib/web3forms";
import ActionButton from "./ActionButton";

type Channel = EnquiryReplyRow["channel"];

const CHANNEL_LABELS: Record<Channel, string> = { email: "email", whatsapp: "WhatsApp" };

/** Saves a copy of a reply. Resolves to null when it could not be saved. */
async function saveReply(
  enquiryId: string,
  channel: Channel,
  message: string
): Promise<EnquiryReplyRow | null> {
  try {
    const res = await fetch(`/api/admin/enquiries/${enquiryId}/replies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, message }),
    });
    if (!res.ok) return null;
    const body: { reply: EnquiryReplyRow } = await res.json();
    return body.reply;
  } catch {
    return null;
  }
}

/**
 * One website enquiry, as a small conversation: the guest's full message, the
 * replies written so far, and a box to write the next one with both in view.
 *
 * The site sends the guest nothing itself. A reply is saved here, then Gmail or
 * WhatsApp opens with it filled in and the enquiry quoted below, and staff
 * press Send there. A reply that can't be saved still opens, with a warning:
 * answering the guest matters more than the copy.
 */
export default function EnquiryCard({ enquiry }: { enquiry: AdminEnquiry }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Replies saved from this page that the server's list may not show yet. */
  const [added, setAdded] = useState<EnquiryReplyRow[]>([]);

  const replies = [
    ...enquiry.replies,
    ...added.filter((a) => !enquiry.replies.some((saved) => saved.id === a.id)),
  ];
  const fieldId = `reply-${enquiry.id}`;
  const isEmpty = reply.trim() === "";

  async function handleSend(channel: Channel) {
    const text = reply.trim();
    if (!text) return;

    const body = replyWithQuote(text, enquiry);
    const opensMailApp = channel === "email" && isMobileDevice();
    const href =
      channel === "whatsapp"
        ? `https://wa.me/?text=${encodeURIComponent(body)}`
        : opensMailApp
          ? mailtoHref(enquiry.email, ENQUIRY_REPLY_SUBJECT, body)
          : gmailComposeHref(enquiry.email, ENQUIRY_REPLY_SUBJECT, body);

    // Claimed before saving: a tab opened after an await is blocked as a popup.
    const tab = opensMailApp ? null : claimTab();
    if (!opensMailApp && !tab) {
      setProblem("Your browser blocked the new tab. Allow pop-ups for this site, then try again.");
      return;
    }

    setIsSaving(true);
    setProblem(null);
    const saved = await saveReply(enquiry.id, channel, text);
    setIsSaving(false);

    if (saved) {
      setAdded((current) => [...current, saved]);
      setReply("");
      router.refresh();
    } else {
      setProblem(
        "This reply could not be saved here, so it won't show in the history. You can still send it from the Gmail or WhatsApp message that opened."
      );
    }

    if (tab) tab.location.href = href;
    else window.location.href = href;
  }

  return (
    <li className="border border-base-dark/10 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <span className="font-display text-base text-base-dark">{enquiry.name}</span>
        <span className="font-body text-[11px] text-base-dark/40">
          {formatDateTime(enquiry.created_at)} · Ref {shortReference(enquiry.id)}
        </span>
      </div>
      <a
        href={`mailto:${enquiry.email}`}
        className="inline-flex items-center gap-1.5 font-body text-xs text-accent-amber hover:underline mb-3"
      >
        <Mail className="w-3.5 h-3.5" /> {enquiry.email}
      </a>
      <p className="font-body text-sm text-base-dark/75 whitespace-pre-wrap break-words leading-relaxed bg-base-light px-4 py-3 mr-6 sm:mr-16">
        {enquiry.message}
      </p>

      {replies.length > 0 && (
        <ul aria-label={`Replies to ${enquiry.name}`} className="mt-3 space-y-3">
          {replies.map((item) => (
            <li
              key={item.id}
              className="ml-6 sm:ml-16 border-l-2 border-accent-amber bg-base-cream px-4 py-3"
            >
              <p className="font-body text-sm text-base-dark whitespace-pre-wrap break-words leading-relaxed">
                {item.message}
              </p>
              <p className="font-body text-[11px] text-base-dark/60 mt-1.5">
                Lodge reply by {CHANNEL_LABELS[item.channel]} · {formatDateTime(item.created_at)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {problem && (
        <p
          role="alert"
          className="mt-3 border border-red-200 bg-red-50 text-red-700 font-body text-sm px-4 py-3"
        >
          {problem}
        </p>
      )}

      {!isOpen ? (
        <div className="mt-4">
          <ActionButton
            busy={false}
            onClick={() => setIsOpen(true)}
            icon={<Reply className="w-4 h-4" />}
            label={replies.length > 0 ? "Reply again" : "Reply"}
            tone="ghost"
          />
        </div>
      ) : (
        <div className="mt-4 pt-4 border-t border-base-dark/10">
          <label
            htmlFor={fieldId}
            className="font-body text-xs uppercase tracking-wider text-base-dark/50 font-semibold block mb-2"
          >
            Your reply to {enquiry.name}
          </label>
          <textarea
            id={fieldId}
            rows={5}
            autoFocus
            maxLength={MAX_REPLY_LENGTH}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            className="w-full font-body text-sm border border-base-dark/20 bg-white px-3 py-2 mb-3 focus:outline-none focus:border-accent-amber resize-y leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              busy={isSaving}
              disabled={isEmpty}
              onClick={() => handleSend("email")}
              icon={<Mail className="w-4 h-4" />}
              label="Reply in Gmail"
              tone="primary"
            />
            <ActionButton
              busy={isSaving}
              disabled={isEmpty}
              onClick={() => handleSend("whatsapp")}
              icon={<MessageCircle className="w-4 h-4" />}
              label="Reply in WhatsApp"
              tone="whatsapp"
            />
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              disabled={isSaving}
              className="font-body text-xs uppercase tracking-wider text-base-dark/50 hover:text-base-dark px-3 disabled:opacity-50"
            >
              Close
            </button>
          </div>
          <p className="font-body text-[11px] text-base-dark/60 mt-3">
            Your reply opens with the enquiry quoted below it. The enquiry form doesn&apos;t ask
            for a phone number, so WhatsApp will ask you to choose the contact. Nothing reaches the
            guest until you press Send there.
          </p>
        </div>
      )}
    </li>
  );
}
