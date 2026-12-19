"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Check,
  X,
  RotateCcw,
  Loader2,
  Mail,
  Phone,
  LogOut,
  ExternalLink,
  MessageSquare,
  MessageCircle,
  AlertTriangle,
} from "lucide-react";
import ActionButton from "./ActionButton";
import EnquiryCard from "./EnquiryCard";
import type { AdminBooking, AdminEnquiry } from "@/lib/data/adminBookings";
import type { BookingStatus, EnquiryRow } from "@/lib/data/types";
import type { WhatsAppHealth } from "@/lib/whatsapp";
import { TOTAL_CHALETS } from "@/lib/data/capacity";
import { CONTACT } from "@/lib/config/contact";
import {
  formatEmailDate,
  isWeb3FormsConfigured,
  sendToLodgeInbox,
  shortReference,
} from "@/lib/web3forms";
import {
  claimTab,
  formatDateTime,
  gmailComposeHref,
  isMobileDevice,
  mailtoHref,
} from "@/lib/admin/compose";
import {
  decisionPlainText,
  decisionSubject,
  toWhatsappNumber,
  type Decision,
} from "@/lib/admin/guestMessage";

interface OccupancyDay {
  date: string;
  capacity: number;
  roomsRemaining: number;
}

interface Props {
  bookings: AdminBooking[];
  enquiries: AdminEnquiry[];
  occupancy: OccupancyDay[];
  loadError: string | null;
  whatsapp: WhatsAppHealth;
}

/** How far back the backlog's "recent enquiries" reach, matching /api/admin/whatsapp. */
const ENQUIRY_WINDOW_DAYS = 30;
/** Cap on enquiries per backlog send, matching /api/admin/whatsapp. */
const MAX_BACKLOG_ENQUIRIES = 10;

function formatDate(value: string): string {
  return new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function isPast(checkOut: string): boolean {
  return checkOut < new Date().toISOString().slice(0, 10);
}

/** The message panel open under a booking, with the text as staff last left it. */
interface Composing {
  id: string;
  decision: Decision;
  subject: string;
  message: string;
}

/** The parts of a booking the guest message templates are written from. */
function messageDetails(booking: AdminBooking) {
  return {
    first_name: booking.first_name,
    last_name: booking.last_name,
    check_in: booking.check_in,
    check_out: booking.check_out,
    guests: booking.guests,
    phone: booking.phone,
    package_name: booking.package_name,
  };
}

/** The green note shown once a status change has been saved. */
function statusNotice(booking: AdminBooking | undefined, status: BookingStatus): string {
  const who = booking ? `${booking.first_name} ${booking.last_name}'s booking` : "The booking";
  if (status === "confirmed") return `${who} is confirmed. It is now under Confirmed, where you can still email or WhatsApp the guest.`;
  if (status === "cancelled") {
    return `${who} is declined and its chalets are free again. It is now under "declined & cancelled", where you can still email or WhatsApp the guest.`;
  }
  return `${who} is back under Awaiting confirmation.`;
}

/** Scrolls a banner into view when it appears, so it isn't missed lower down the page. */
function revealOnMount(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/**
 * The backlog as one email to the lodge inbox. Web3Forms prints each field as
 * its own row, so every booking and enquiry gets a numbered field of its own.
 */
function backlogEmail(awaiting: AdminBooking[], recentEnquiries: EnquiryRow[]) {
  const fields: Record<string, string> = {
    Type: "Backlog digest",
    Summary:
      `${awaiting.length} booking${awaiting.length === 1 ? "" : "s"} awaiting confirmation, ` +
      `${recentEnquiries.length} recent enquir${recentEnquiries.length === 1 ? "y" : "ies"}`,
  };

  awaiting.forEach((b, i) => {
    fields[`Booking ${i + 1}`] = [
      `Ref ${shortReference(b.id)}`,
      `${b.first_name} ${b.last_name}`,
      `${formatEmailDate(b.check_in)} to ${formatEmailDate(b.check_out)} (${b.nights} ${b.nights === 1 ? "night" : "nights"})`,
      `${b.guests} ${b.guests === 1 ? "guest" : "guests"}, ${b.chalets} ${b.chalets === 1 ? "chalet" : "chalets"}`,
      b.package_name ?? "No package chosen",
      b.email,
      b.phone ?? "No phone",
    ].join(" | ");
  });

  recentEnquiries.forEach((e, i) => {
    const message = e.message.replace(/\s+/g, " ").trim();
    fields[`Enquiry ${i + 1}`] = [
      `Ref ${shortReference(e.id)}`,
      e.name,
      e.email,
      `received ${formatDateTime(e.created_at)}`,
      message.length > 300 ? `${message.slice(0, 300)}...` : message,
    ].join(" | ");
  });

  fields["Admin page"] = `${window.location.origin}/admin`;

  return {
    subject:
      `Xhabe backlog: ${awaiting.length} booking${awaiting.length === 1 ? "" : "s"} awaiting confirmation, ` +
      `${recentEnquiries.length} recent enquir${recentEnquiries.length === 1 ? "y" : "ies"}`,
    replyTo: CONTACT.email,
    fields,
  };
}

export default function AdminDashboard({
  bookings: savedBookings,
  enquiries,
  occupancy,
  loadError,
  whatsapp,
}: Props) {
  /** Whether website forms email the lodge inbox (Web3Forms key present in this build). */
  const formEmailsOn = isWeb3FormsConfigured();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  /** The booking whose message panel is open, before or after its decision is saved. */
  const [composing, setComposing] = useState<Composing | null>(null);

  /**
   * Statuses saved here that the server's list doesn't show yet. Opening Gmail
   * or WhatsApp puts this page in the background, where its refresh can be
   * delayed, so a decided booking moves without waiting for it. A fresh list
   * from the server replaces these.
   */
  const [savedStatuses, setSavedStatuses] = useState<Record<string, BookingStatus>>({});
  const [lastSavedBookings, setLastSavedBookings] = useState(savedBookings);
  if (savedBookings !== lastSavedBookings) {
    setLastSavedBookings(savedBookings);
    setSavedStatuses({});
  }
  const bookings = savedBookings.map((b) => ({ ...b, status: savedStatuses[b.id] ?? b.status }));

  /** Opens the message panel under a booking, starting from the lodge's template. */
  function openComposer(id: string, decision: Decision) {
    const booking = bookings.find((b) => b.id === id);
    if (!booking) return;
    const details = messageDetails(booking);
    setComposing({
      id,
      decision,
      subject: decisionSubject(decision, details),
      message: decisionPlainText(decision, details),
    });
  }

  function editMessage(changes: Partial<Pick<Composing, "subject" | "message">>) {
    setComposing((current) => (current ? { ...current, ...changes } : current));
  }

  async function setStatus(
    id: string,
    status: BookingStatus,
    options: { note?: string } = {}
  ): Promise<boolean> {
    setBusyId(id);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch(`/api/admin/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...options }),
      });
      const body = await res.json();

      if (!res.ok) {
        setError(body.error ?? "Could not update the booking.");
        return false;
      }

      // The site sends the guest nothing. Telling them is done by staff, from
      // the WhatsApp or email buttons in the composer, which stays open on the
      // booking after the decision so either can still be used.
      setSavedStatuses((current) => ({ ...current, [id]: status }));
      if (status === "pending") setComposing(null);
      if (status === "cancelled") setShowCancelled(true);
      setNotice(statusNotice(bookings.find((b) => b.id === id), status));
      // Re-run the server component so the list and occupancy strip both
      // reflect the change without a manual reload.
      startTransition(() => router.refresh());
      return true;
    } catch {
      setError("Could not reach the server.");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const [sendingDigest, setSendingDigest] = useState(false);

  /**
   * Sends everything still waiting to the lodge, on both channels:
   *   - WhatsApp, through /api/admin/whatsapp (server side), when configured.
   *   - Email to the lodge inbox, as ONE Web3Forms submission sent from this
   *     browser (Web3Forms' free plan is browser-only), when a key is set.
   * "Waiting" matches the WhatsApp route: bookings pending a decision whose
   * stay hasn't ended, and enquiries from the last 30 days (at most 10).
   */
  async function sendBacklog() {
    const since = Date.now() - ENQUIRY_WINDOW_DAYS * 86_400_000;
    const recentEnquiries = enquiries
      .filter((e) => Date.parse(e.created_at) >= since)
      .slice(0, MAX_BACKLOG_ENQUIRIES);

    setError(null);
    setNotice(null);

    if (awaiting.length === 0 && recentEnquiries.length === 0) {
      setNotice("Nothing to send: no bookings awaiting a decision and no recent enquiries.");
      return;
    }

    setSendingDigest(true);
    const done: string[] = [];
    const problems: string[] = [];

    // --- WhatsApp -----------------------------------------------------------
    if (whatsapp.configured) {
      try {
        const res = await fetch("/api/admin/whatsapp", { method: "POST" });
        const body = await res.json();
        if (!res.ok) {
          problems.push(`WhatsApp not sent. ${body.error ?? "The WhatsApp service refused the message."}`);
        } else if (body.total > 0 && body.delivered < body.total) {
          problems.push(
            `WhatsApp: only ${body.delivered} of ${body.total} items arrived. ${body.reason ?? ""}`.trim()
          );
        } else {
          done.push(`WhatsApp: sent to ${body.to}.`);
        }
      } catch {
        problems.push("WhatsApp not sent. Could not reach the server.");
      }
    }

    // --- Email --------------------------------------------------------------
    if (formEmailsOn) {
      const result = await sendToLodgeInbox(backlogEmail(awaiting, recentEnquiries));
      if (result.sent) done.push(`Email: sent to the lodge inbox.`);
      else problems.push(`Email not sent. ${result.reason ?? ""}`.trim());
    }

    const summary = `${awaiting.length} booking${awaiting.length === 1 ? "" : "s"} awaiting a decision and ${recentEnquiries.length} recent enquir${recentEnquiries.length === 1 ? "y" : "ies"}`;
    if (done.length > 0) setNotice(`Backlog of ${summary}. ${done.join(" ")}`);
    if (problems.length > 0) setError(problems.join(" "));
    setSendingDigest(false);
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    // Hard navigation rather than router.refresh(): a soft refresh leaves the
    // already-rendered guest details sitting on screen, so signing out and
    // handing the laptop over would still show them. Replacing the document
    // discards the client tree outright.
    window.location.replace("/admin");
  }

  const awaiting = bookings.filter((b) => b.status === "pending" && !isPast(b.check_out));
  const confirmed = bookings.filter((b) => b.status === "confirmed" && !isPast(b.check_out));
  const past = bookings.filter((b) => b.status !== "cancelled" && isPast(b.check_out));
  const cancelled = bookings.filter((b) => b.status === "cancelled");

  const chaletsHeldByPending = awaiting.reduce((sum, b) => sum + b.chalets, 0);

  return (
    <main className="min-h-screen bg-base-light">
      {/* Header */}
      <header className="bg-base-dark text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
          <div>
            <span className="font-display text-2xl tracking-widest block leading-none">XHABE</span>
            <span className="font-body text-[10px] uppercase tracking-[0.3em] text-white/50">
              Lodge Admin
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 font-body text-[11px] uppercase tracking-wider text-white/60 hover:text-accent-amber transition-colors"
            >
              View site <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 font-body text-[11px] uppercase tracking-wider text-white/60 hover:text-accent-amber transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {(loadError || error) && (
          <p
            ref={revealOnMount}
            role="alert"
            className="border border-red-200 bg-red-50 text-red-700 font-body text-sm px-4 py-3"
          >
            {loadError ?? error}
          </p>
        )}

        {!formEmailsOn && (
          <div className="border border-amber-300 bg-amber-50 px-4 py-3">
            <p className="flex items-start gap-2 font-body text-sm text-amber-900 leading-relaxed">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>
                <strong>Website forms are not emailing the lodge inbox.</strong> Every booking
                and enquiry is still saved and listed below
                {whatsapp.configured ? ", and WhatsApp alerts still go out" : ""}.
              </span>
            </p>
            <p className="font-body text-xs text-amber-800/80 leading-relaxed mt-2 pl-6">
              <strong>To fix:</strong> set NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY in the site&apos;s
              environment variables, then redeploy.
            </p>
          </div>
        )}

        {notice && (
          <p
            ref={revealOnMount}
            role="status"
            className="border border-green-200 bg-green-50 text-green-800 font-body text-sm px-4 py-3"
          >
            {notice}
          </p>
        )}

        {/* At a glance: each figure links to its part of the page */}
        <section aria-label="At a glance" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Awaiting decision", value: awaiting.length, accent: awaiting.length > 0, target: "awaiting" },
            { label: "Chalets held by those", value: chaletsHeldByPending, accent: false, target: "nights" },
            { label: "Confirmed upcoming", value: confirmed.length, accent: false, target: "confirmed" },
            { label: "Enquiries", value: enquiries.length, accent: false, target: "enquiries" },
          ].map((stat) => (
            <a
              key={stat.label}
              href={`#${stat.target}`}
              className={`block border p-4 bg-white transition-colors hover:border-accent-amber hover:bg-base-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-amber ${
                stat.accent ? "border-accent-amber" : "border-base-dark/10"
              }`}
            >
              <div className="font-display text-3xl text-base-dark leading-none mb-1">
                {stat.value}
              </div>
              <div className="font-body text-[10px] uppercase tracking-wider text-base-dark/50">
                {stat.label}
              </div>
            </a>
          ))}
        </section>

        {/* Alerts: WhatsApp and email */}
        <section className="border border-base-dark/10 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <p className="flex items-start gap-2 font-body text-sm text-base-dark/75 leading-relaxed">
              <MessageCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-accent-amber" />
              {whatsapp.configured ? (
                <span>
                  <strong className="text-base-dark">WhatsApp alerts on.</strong> New bookings and
                  enquiries are sent to {whatsapp.toDisplay}.
                </span>
              ) : (
                <span>
                  <strong className="text-base-dark">WhatsApp alerts off.</strong> {whatsapp.problem}
                </span>
              )}
            </p>
            <p className="flex items-start gap-2 font-body text-sm text-base-dark/75 leading-relaxed">
              <Mail className="w-4 h-4 mt-0.5 flex-shrink-0 text-accent-amber" />
              {formEmailsOn ? (
                <span>
                  <strong className="text-base-dark">Form emails on.</strong> New bookings and
                  enquiries are emailed to the lodge inbox. Guests get no automatic email.
                </span>
              ) : (
                <span>
                  <strong className="text-base-dark">Form emails off.</strong> No Web3Forms key is
                  set.
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={sendBacklog}
            disabled={(!whatsapp.configured && !formEmailsOn) || sendingDigest}
            title="Sends bookings awaiting a decision and recent enquiries to WhatsApp and the lodge inbox"
            className="inline-flex items-center gap-2 bg-base-dark text-white font-body text-xs uppercase tracking-wider px-4 py-2.5 hover:bg-accent-amber transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sendingDigest ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <MessageCircle className="w-3.5 h-3.5" />
            )}
            Send backlog
          </button>
        </section>

        {/* Next 14 nights */}
        <section id="nights" className="scroll-mt-6">
          <h2 className="font-display text-xl text-base-dark mb-1">Next 14 nights</h2>
          <p className="font-body text-xs text-base-dark/50 mb-4">
            Chalets still free each night, out of {TOTAL_CHALETS}. Pending requests are already
            counted. Declining one puts its chalets back.
          </p>
          <div className="flex gap-1 overflow-x-auto pb-2">
            {occupancy.map((day) => {
              const taken = day.capacity - day.roomsRemaining;
              const full = day.roomsRemaining === 0;
              return (
                <div
                  key={day.date}
                  title={`${formatDate(day.date)}: ${day.roomsRemaining} of ${day.capacity} free`}
                  className={`flex-1 min-w-[44px] border p-2 text-center ${
                    full
                      ? "border-red-200 bg-red-50"
                      : taken > 0
                        ? "border-amber-200 bg-amber-50"
                        : "border-base-dark/10 bg-white"
                  }`}
                >
                  <div className="font-body text-[9px] uppercase tracking-wider text-base-dark/40">
                    {new Date(day.date + "T00:00:00Z").toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </div>
                  <div
                    className={`font-display text-lg leading-tight ${
                      full ? "text-red-600" : "text-base-dark"
                    }`}
                  >
                    {day.roomsRemaining}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Awaiting decision */}
        <BookingSection
          id="awaiting"
          title="Awaiting your decision"
          empty="Nothing waiting. New booking requests appear here."
          bookings={awaiting}
          busyId={busyId}
          pending={pending}
          onSetStatus={setStatus}
          composing={composing}
          onCompose={openComposer}
          onEditMessage={editMessage}
          onCancelCompose={() => setComposing(null)}
          actions={["confirm", "decline"]}
        />

        {/* Confirmed */}
        <BookingSection
          id="confirmed"
          title="Confirmed"
          empty="No confirmed stays coming up."
          bookings={confirmed}
          busyId={busyId}
          pending={pending}
          onSetStatus={setStatus}
          composing={composing}
          onCompose={openComposer}
          onEditMessage={editMessage}
          onCancelCompose={() => setComposing(null)}
          actions={["message", "decline"]}
        />

        {/* Past */}
        {past.length > 0 && (
          <BookingSection
            title="Past stays"
            empty=""
            bookings={past}
            busyId={busyId}
            pending={pending}
            onSetStatus={setStatus}
          composing={composing}
          onCompose={openComposer}
          onEditMessage={editMessage}
          onCancelCompose={() => setComposing(null)}
            actions={[]}
            muted
          />
        )}

        {/* Cancelled */}
        {cancelled.length > 0 && (
          <section>
            <button
              type="button"
              onClick={() => setShowCancelled((v) => !v)}
              className="font-body text-xs uppercase tracking-wider text-base-dark/50 hover:text-accent-amber transition-colors mb-4"
            >
              {showCancelled ? "Hide" : "Show"} declined &amp; cancelled ({cancelled.length})
            </button>
            {showCancelled && (
              <BookingSection
                title=""
                empty=""
                bookings={cancelled}
                busyId={busyId}
                pending={pending}
                onSetStatus={setStatus}
                composing={composing}
                onCompose={openComposer}
          onEditMessage={editMessage}
                onCancelCompose={() => setComposing(null)}
                actions={["message", "reinstate"]}
                muted
              />
            )}
          </section>
        )}

        {/* Enquiries */}
        <section id="enquiries" className="scroll-mt-6">
          <h2 className="font-display text-xl text-base-dark mb-4">Recent enquiries</h2>
          {enquiries.length === 0 ? (
            <p className="font-body text-sm text-base-dark/50">No enquiries yet.</p>
          ) : (
            <ul className="space-y-3">
              {enquiries.map((enquiry) => (
                <EnquiryCard key={enquiry.id} enquiry={enquiry} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

// ============================================================================

type Action = "message" | "confirm" | "decline" | "reinstate";

type EditMessage = (changes: Partial<Pick<Composing, "subject" | "message">>) => void;

type SetStatus = (
  id: string,
  status: BookingStatus,
  options?: { note?: string }
) => Promise<boolean>;

/**
 * The panel that opens under a booking when staff press Confirm or Decline.
 *
 * The decision and the message to the guest are taken together deliberately:
 * silently flipping a status leaves the guest waiting on an answer that was
 * already made. The message starts from the lodge's template for that decision
 * and staff can edit it here. The site sends the guest nothing itself: the main
 * button saves the decision and opens Gmail addressed to the guest, and staff
 * press Send there. WhatsApp is always offered too: without a usable number it
 * opens with the message and staff choose the contact.
 *
 * Once the decision is saved the panel stays with the booking, and its buttons
 * only open the message, so staff can use both channels or write again later.
 */
function DecisionComposer({
  booking,
  composing,
  busy,
  onCancel,
  onEditMessage,
  onSetStatus,
}: {
  booking: AdminBooking;
  composing: Composing;
  busy: boolean;
  onCancel: () => void;
  onEditMessage: EditMessage;
  onSetStatus: SetStatus;
}) {
  const { decision, subject, message } = composing;
  /** The decision is already saved, so the buttons only open the message. */
  const decided = booking.status === decision;
  const confirming = decision === "confirmed";
  const whatsappNumber = toWhatsappNumber(booking.phone);
  const gmailHref = gmailComposeHref(booking.email, subject, message);
  // Without a number WhatsApp still opens with the message, and asks staff to
  // pick who to send it to.
  const whatsappHref = `https://wa.me/${whatsappNumber ?? ""}?text=${encodeURIComponent(message)}`;

  /**
   * Saves the decision, then sends the already-open tab on to the message.
   * The tab is claimed before the request goes out: one opened after an await
   * is blocked as a popup.
   */
  async function decideAndOpen(href: string) {
    if (decided) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    const tab = claimTab();
    const ok = await onSetStatus(booking.id, decision);
    if (ok && tab) tab.location.href = href;
    else tab?.close();
  }

  /**
   * Saves the decision, then opens a new email to the guest: Gmail's compose
   * screen on a computer, the phone's mail app on a phone.
   */
  async function decideAndEmail() {
    if (!isMobileDevice()) return decideAndOpen(gmailHref);
    const ok = decided || (await onSetStatus(booking.id, decision));
    if (ok) window.location.href = mailtoHref(booking.email, subject, message);
  }

  const fieldLabel =
    "font-body text-xs uppercase tracking-wider text-base-dark/50 font-semibold block mb-2";
  const fieldInput =
    "w-full font-body text-sm border border-base-dark/20 bg-white px-3 py-2 mb-3 focus:outline-none focus:border-accent-amber";

  return (
    <div
      ref={decided ? revealOnMount : undefined}
      className="mt-5 pt-5 border-t border-base-dark/10"
    >
      <p className="font-body text-sm text-base-dark/80 mb-4">
        {decided ? (
          <>
            <strong>{booking.first_name}</strong>&apos;s booking is{" "}
            {confirming ? "confirmed" : "declined"}. You can still send them this message.
          </>
        ) : confirming ? (
          <>
            Confirming <strong>{booking.first_name}</strong>&apos;s stay. Their chalets are
            already held, so the calendar won&apos;t change.
          </>
        ) : (
          <>
            Declining <strong>{booking.first_name}</strong>&apos;s request. This releases{" "}
            {booking.chalets} {booking.chalets === 1 ? "chalet" : "chalets"} back to the
            calendar.
          </>
        )}
      </p>

      <p className={fieldLabel}>To</p>
      <p className="font-body text-sm text-base-dark mb-3">
        {booking.first_name} {booking.last_name} &lt;{booking.email}&gt;
      </p>

      <label htmlFor={`subject-${booking.id}`} className={fieldLabel}>
        Subject
      </label>
      <input
        id={`subject-${booking.id}`}
        type="text"
        value={subject}
        onChange={(event) => onEditMessage({ subject: event.target.value })}
        className={fieldInput}
      />

      <label htmlFor={`message-${booking.id}`} className={fieldLabel}>
        Message to the guest (edit before sending if you like)
      </label>
      <textarea
        id={`message-${booking.id}`}
        rows={12}
        value={message}
        onChange={(event) => onEditMessage({ message: event.target.value })}
        className={`${fieldInput} resize-y leading-relaxed`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          busy={busy}
          onClick={decideAndEmail}
          icon={<Mail className="w-4 h-4" />}
          label={decided ? "Open Gmail" : confirming ? "Confirm & open Gmail" : "Decline & open Gmail"}
          tone={decided || confirming ? "primary" : "danger"}
        />

        <ActionButton
          busy={busy}
          onClick={() => decideAndOpen(whatsappHref)}
          icon={<MessageCircle className="w-4 h-4" />}
          label={
            decided
              ? "Open WhatsApp"
              : confirming
                ? "Confirm & open WhatsApp"
                : "Decline & open WhatsApp"
          }
          tone="whatsapp"
        />

        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="font-body text-xs uppercase tracking-wider text-base-dark/50 hover:text-base-dark px-3 disabled:opacity-50"
        >
          {decided ? "Close" : "Back"}
        </button>
      </div>

      <p className="font-body text-[11px] text-base-dark/40 mt-3">
        Gmail opens in a new tab with this message to {booking.email}
        {whatsappNumber
          ? ` (or WhatsApp, to +${whatsappNumber})`
          : `. ${booking.phone ? "The phone number given doesn't work with WhatsApp" : "This guest gave no phone number"}, so WhatsApp will ask you to choose the contact`}
        . Nothing reaches the guest
        until you press Send there.
      </p>
    </div>
  );
}

function BookingSection({
  id,
  title,
  empty,
  bookings,
  busyId,
  pending,
  onSetStatus,
  actions,
  muted = false,
  composing,
  onCompose,
  onEditMessage,
  onCancelCompose,
}: {
  id?: string;
  title: string;
  empty: string;
  bookings: AdminBooking[];
  busyId: string | null;
  pending: boolean;
  onSetStatus: SetStatus;
  actions: Action[];
  muted?: boolean;
  composing: Composing | null;
  onCompose: (id: string, decision: Decision) => void;
  onEditMessage: EditMessage;
  onCancelCompose: () => void;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      {title && <h2 className="font-display text-xl text-base-dark mb-4">{title}</h2>}
      {bookings.length === 0 ? (
        empty ? (
          <p className="font-body text-sm text-base-dark/50">{empty}</p>
        ) : null
      ) : (
        <ul className="space-y-3">
          {bookings.map((booking) => {
            const busy = busyId === booking.id || pending;
            const isComposing = composing?.id === booking.id;
            return (
              <li
                key={booking.id}
                className={`border bg-white p-5 ${
                  muted ? "border-base-dark/10 opacity-70" : "border-base-dark/10"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-1">
                      <span className="font-display text-lg text-base-dark">
                        {booking.first_name} {booking.last_name}
                      </span>
                      <StatusPill status={booking.status} />
                    </div>

                    <p className="font-body text-sm text-base-dark/80 mb-2">
                      {formatDate(booking.check_in)} → {formatDate(booking.check_out)}
                      <span className="text-base-dark/45">
                        {" · "}
                        {booking.nights} {booking.nights === 1 ? "night" : "nights"}
                        {" · "}
                        {booking.guests} {booking.guests === 1 ? "guest" : "guests"}
                        {" · "}
                        {booking.chalets} {booking.chalets === 1 ? "chalet" : "chalets"}
                      </span>
                    </p>

                    {booking.package_name && (
                      <p className="font-body text-xs text-accent-amber font-semibold uppercase tracking-wider mb-2">
                        {booking.package_name}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2">
                      <a
                        href={`mailto:${booking.email}`}
                        className="inline-flex items-center gap-1.5 font-body text-xs text-base-dark/70 hover:text-accent-amber transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" /> {booking.email}
                      </a>
                      {booking.phone && (
                        <a
                          href={`tel:${booking.phone.replace(/\s/g, "")}`}
                          className="inline-flex items-center gap-1.5 font-body text-xs text-base-dark/70 hover:text-accent-amber transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" /> {booking.phone}
                        </a>
                      )}
                    </div>

                    {booking.details && (
                      <p className="flex items-start gap-1.5 font-body text-xs text-base-dark/60 leading-relaxed max-w-prose">
                        <MessageSquare className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                        <span className="whitespace-pre-wrap">{booking.details}</span>
                      </p>
                    )}

                    <p className="font-body text-[11px] text-base-dark/35 mt-2">
                      Requested {formatDateTime(booking.created_at)}
                      {" · "}Ref {shortReference(booking.id)}
                    </p>
                  </div>

                  {actions.length > 0 && !isComposing && (
                    <div className="flex flex-wrap gap-2">
                      {actions.includes("message") && booking.status !== "pending" && (
                        <ActionButton
                          busy={false}
                          onClick={() => onCompose(booking.id, booking.status as Decision)}
                          icon={
                            <>
                              <Mail className="w-4 h-4" />
                              <MessageCircle className="w-4 h-4" />
                            </>
                          }
                          label="Email or WhatsApp"
                          tone="ghost"
                        />
                      )}
                      {actions.includes("confirm") && (
                        <ActionButton
                          busy={busy}
                          onClick={() => onCompose(booking.id, "confirmed")}
                          icon={<Check className="w-4 h-4" />}
                          label="Confirm"
                          tone="primary"
                        />
                      )}
                      {actions.includes("decline") && (
                        <ActionButton
                          busy={busy}
                          onClick={() => onCompose(booking.id, "cancelled")}
                          icon={<X className="w-4 h-4" />}
                          label={booking.status === "confirmed" ? "Cancel" : "Decline"}
                          tone="danger"
                        />
                      )}
                      {actions.includes("reinstate") && (
                        // Internal bookkeeping — the guest is not told about it.
                        <ActionButton
                          busy={busy}
                          onClick={() => onSetStatus(booking.id, "pending")}
                          icon={<RotateCcw className="w-4 h-4" />}
                          label="Reinstate"
                          tone="ghost"
                        />
                      )}
                    </div>
                  )}
                </div>

                {isComposing && composing && (
                  <DecisionComposer
                    booking={booking}
                    composing={composing}
                    busy={busy && booking.status !== composing.decision}
                    onCancel={onCancelCompose}
                    onEditMessage={onEditMessage}
                    onSetStatus={onSetStatus}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StatusPill({ status }: { status: BookingStatus }) {
  const styles: Record<BookingStatus, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    confirmed: "bg-green-50 text-green-700 border-green-200",
    cancelled: "bg-base-dark/5 text-base-dark/50 border-base-dark/10",
  };
  return (
    <span
      className={`font-body text-[10px] uppercase tracking-wider font-semibold border px-2 py-0.5 ${styles[status]}`}
    >
      {status}
    </span>
  );
}
