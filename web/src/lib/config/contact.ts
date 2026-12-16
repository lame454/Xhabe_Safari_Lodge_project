/*
 * ============================================================================
 * The lodge's contact details — single source of truth.
 * ============================================================================
 * Every contact touchpoint on the site reads from here, so these are the only
 * place the lodge's address, phone or email should ever appear. Do not
 * hardcode them in components or pages.
 *
 * Notes, both external to this code:
 *
 *   1. The public email is on the lodge's older domain, xhabesafarilodge.com,
 *      because that domain has a working mailbox (Bluehost mail server) and
 *      xhabesafari.com has none. The mailbox only keeps working while the
 *      lodge keeps its Bluehost hosting for that domain.
 *
 *   2. The site never sends mail as this mailbox. Booking and enquiry
 *      alerts reach it through Web3Forms (see lib/web3forms.ts), and which
 *      inbox they land in is set by the Web3Forms access key, not by code.
 *      Guests get no automatic email; staff reply from this inbox themselves.
 * ============================================================================
 */

/**
 * The lodge's public contact details.
 *
 * `phoneE164` / `whatsappNumber` are the machine-readable forms — WhatsApp's
 * wa.me links require the full international number with no `+`, spaces, or
 * dashes, so they are stored separately from the display string rather than
 * being stripped at each call site.
 */
export const CONTACT = {
  /**
   * Shown to guests everywhere the site lists an email, and the inbox the
   * lodge replies to guests from.
   *
   * On the older domain on purpose: see note 1 in the header above.
   */
  email: "reservations@xhabesafarilodge.com",

  /** Human-readable phone number, for on-screen text. */
  phoneDisplay: "+267 75 497 183",
  /** E.164 form, for tel: links. */
  phoneE164: "+26775497183",
  /**
   * WhatsApp is on a different number from the phone line above, so every
   * "WhatsApp us" link and any text naming the WhatsApp number reads these.
   */
  whatsappDisplay: "+267 71 285 116",
  /** Digits only, no leading +, for wa.me deep links. */
  whatsappNumber: "26771285116",

  addressLines: [
    "Plot 1504, Muchenje",
    "Chobe Region, Ngoma",
    "Botswana",
  ],
  addressOneLine: "Ngoma Road, Mabele Village, Chobe District, Botswana",
  postalAddress: "P.O. Box 90, Kasane, Botswana",

  responseTime: "We reply within 24 hours",

  social: {
    facebook: "https://facebook.com/xhabesafarilodge",
    instagram: "https://instagram.com/xhabe_safari_lodge",
  },
} as const;

/** `mailto:` href, optionally with a prefilled subject. */
export function mailtoHref(subject?: string): string {
  const base = `mailto:${CONTACT.email}`;
  return subject ? `${base}?subject=${encodeURIComponent(subject)}` : base;
}

/** `tel:` href in E.164 form. */
export function telHref(): string {
  return `tel:${CONTACT.phoneE164}`;
}

/**
 * WhatsApp click-to-chat deep link.
 *
 * Format is `https://wa.me/<international number, digits only>` with an
 * optional URL-encoded `?text=` prefill — this is WhatsApp's documented
 * universal link and works on web, iOS, and Android.
 */
export function whatsappHref(message?: string): string {
  const base = `https://wa.me/${CONTACT.whatsappNumber}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
