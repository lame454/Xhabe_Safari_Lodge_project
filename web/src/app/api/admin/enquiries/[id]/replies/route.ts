import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAuthenticated } from "@/lib/admin/auth";
import { MAX_REPLY_LENGTH } from "@/lib/admin/enquiryReply";
import { createAdminClient } from "@/lib/supabase/server";

const replySchema = z.object({
  channel: z.enum(["email", "whatsapp"]),
  message: z.string().trim().min(1).max(MAX_REPLY_LENGTH),
});

/** Postgres: the enquiry this reply points at doesn't exist. */
const FOREIGN_KEY_VIOLATION = "23503";

/**
 * POST /api/admin/enquiries/:id/replies: keep a copy of a reply staff wrote.
 *
 * Nothing is sent to the guest from here. Staff send the reply themselves from
 * Gmail or WhatsApp, which the dashboard opens with the text filled in.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Unknown enquiry." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = replySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Write a reply of up to ${MAX_REPLY_LENGTH} characters.` },
      { status: 400 }
    );
  }

  try {
    const { data, error } = await createAdminClient()
      .from("enquiry_replies")
      .insert({ enquiry_id: id, ...parsed.data })
      .select()
      .single();

    if (error?.code === FOREIGN_KEY_VIOLATION) {
      return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
    }
    if (error || !data) {
      console.error("Failed to save enquiry reply:", error);
      return NextResponse.json({ error: "Could not save the reply." }, { status: 500 });
    }
    return NextResponse.json({ reply: data }, { status: 201 });
  } catch (err) {
    console.error("Saving an enquiry reply threw:", err);
    return NextResponse.json({ error: "Could not reach the database." }, { status: 500 });
  }
}
