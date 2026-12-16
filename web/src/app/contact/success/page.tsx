import type { Metadata } from "next";
import NavBar from "@/components/NavBar";
import Footer from "@/components/Footer";
import Button from "@/components/Button";
import { CheckCircle2 } from "lucide-react";
import { CONTACT, whatsappHref } from "@/lib/config/contact";
import { shortReference } from "@/lib/web3forms";

export const metadata: Metadata = {
  title: "Request Received | Xhabe Safari Lodge",
  description: "Thank you for contacting Xhabe Safari Lodge. The team will reply by email within 24 hours.",
  robots: { index: false, follow: true },
};

/**
 * Shown after a booking request or an enquiry is saved.
 *
 * The site sends the guest no automatic confirmation email, so this page is
 * the guest's only receipt. It says who will reply and from which address,
 * and shows the reference so the guest has something to quote.
 */
export default async function ContactSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; ref?: string }>;
}) {
  const { type, ref } = await searchParams;
  const isBooking = type === "booking";
  // Only show something that looks like one of our ids, never arbitrary text from the URL.
  const reference = ref && /^[0-9a-f-]{8,36}$/i.test(ref) ? shortReference(ref) : null;

  return (
    <>
      <NavBar />
      <main className="min-h-[70vh] bg-base-cream-light flex items-center">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
          <div className="flex justify-center mb-8">
            <div className="w-16 h-16 bg-accent-amber/10 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-accent-amber" />
            </div>
          </div>
          <h1 className="font-display text-4xl text-base-dark mb-5">
            {isBooking ? "Booking Request Received" : "Message Received"}
          </h1>
          <p className="font-body text-sm text-base-dark/70 leading-loose mb-6">
            {isBooking
              ? "Thank you. Your booking request has reached the Xhabe team. Your chalets are held while we confirm final availability and prepare your quote."
              : "Thank you for reaching out. Your enquiry has reached the Xhabe team, and we will come back to you with availability, rates and a personalised quote."}
          </p>
          <p className="font-body text-sm text-base-dark/70 leading-loose mb-6">
            {CONTACT.responseTime}. Our reply will come by email from{" "}
            <strong className="text-base-dark">{CONTACT.email}</strong>, so please check your spam
            folder if you don&apos;t see it.
          </p>
          {reference && (
            <p className="font-body text-sm text-base-dark/70 mb-6">
              Your reference: <strong className="text-base-dark tracking-wider">{reference}</strong>
            </p>
          )}
          <p className="font-body text-sm text-base-dark/50 mb-12">
            Need an answer sooner? Call{" "}
            <a href={`tel:${CONTACT.phoneE164}`} className="text-accent-amber hover:underline">
              {CONTACT.phoneDisplay}
            </a>{" "}
            or{" "}
            <a
              href={whatsappHref(
                reference
                  ? `Hello Xhabe Safari Lodge, I sent a request through your website (reference ${reference}).`
                  : "Hello Xhabe Safari Lodge, I sent a request through your website."
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-amber hover:underline"
            >
              message us on WhatsApp
            </a>
            .
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Button href="/" variant="primary">
              Back to Home
            </Button>
            <Button href="/gallery" variant="secondary">
              View Gallery
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
