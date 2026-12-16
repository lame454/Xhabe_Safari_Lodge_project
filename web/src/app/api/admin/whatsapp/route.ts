import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/admin/auth";
import { getAdminBookings, getAdminEnquiries } from "@/lib/data/adminBookings";
import { bookingAlert, enquiryAlert, sendWhatsAppDigest, whatsappHealth } from "@/lib/whatsapp";

/** A CallMeBot digest pauses briefly between parts, so allow more than the default. */
export const maxDuration = 60;

/** How far back "recent enquiries" reaches. */
const ENQUIRY_WINDOW_DAYS = 30;
/** Cap on enquiries per send, so an old backlog cannot flood the phone. */
const MAX_ENQUIRIES = 10;

/**
 * POST /api/admin/whatsapp: send the current backlog to the lodge's WhatsApp.
 *
 * "Backlog" matches what the admin page shows: bookings still awaiting a
 * decision (pending, stay not yet over) and enquiries from the last 30 days.
 */
export async function POST() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }

  const health = whatsappHealth();
  if (!health.configured) {
    return NextResponse.json({ error: health.problem }, { status: 503 });
  }

  const [{ bookings, error }, { enquiries, error: enquiryError }] = await Promise.all([
    getAdminBookings(),
    getAdminEnquiries(),
  ]);
  if (error || enquiryError) {
    return NextResponse.json({ error: error ?? enquiryError }, { status: 503 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const since = Date.now() - ENQUIRY_WINDOW_DAYS * 86_400_000;

  const awaiting = bookings.filter((b) => b.status === "pending" && b.check_out >= today);
  const recent = enquiries
    .filter((e) => Date.parse(e.created_at) >= since)
    .slice(0, MAX_ENQUIRIES);

  const alerts = [
    ...awaiting.map((b) => bookingAlert(b, b.package_name, "Awaiting your decision")),
    ...recent.map((e) => enquiryAlert(e, "Enquiry")),
  ];

  if (alerts.length === 0) {
    return NextResponse.json({ delivered: 0, total: 0, bookings: 0, enquiries: 0 });
  }

  const heading = `Xhabe backlog: ${awaiting.length} booking${awaiting.length === 1 ? "" : "s"} awaiting decision, ${recent.length} recent enquir${recent.length === 1 ? "y" : "ies"}`;
  const result = await sendWhatsAppDigest(heading, alerts);

  if (result.delivered === 0) {
    return NextResponse.json(
      { error: result.reason ?? "Nothing was delivered.", ...result },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ...result,
    bookings: awaiting.length,
    enquiries: recent.length,
    to: health.toDisplay,
  });
}
