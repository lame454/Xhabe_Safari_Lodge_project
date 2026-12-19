/** Browser-side helpers for handing a message to Gmail, a mail app or WhatsApp. */

/**
 * Opens a new tab straight away, while the click still counts as the user's,
 * so the browser doesn't block it as a popup. Not opened with "noopener":
 * that makes window.open return null, leaving no way to send the tab on. The
 * link back to this page is cut by hand instead.
 */
export function claimTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

/**
 * Gmail's compose screen in a desktop browser, with the message filled in.
 * Encoded with encodeURIComponent rather than URLSearchParams, which turns
 * spaces into "+" signs.
 */
export function gmailComposeHref(to: string, subject: string, body: string): string {
  const query = [
    "view=cm",
    "fs=1",
    `to=${encodeURIComponent(to)}`,
    `su=${encodeURIComponent(subject)}`,
    `body=${encodeURIComponent(body)}`,
  ].join("&");
  return `https://mail.google.com/mail/?${query}`;
}

/** A new email to the guest in the device's mail app (the Gmail app on most phones). */
export function mailtoHref(to: string, subject: string, body: string): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Phones and tablets send mail.google.com links to the Gmail app or its mobile
 * site, which drop the compose details and just show the inbox. There a mailto
 * link is what opens a new email with everything filled in.
 */
export function isMobileDevice(): boolean {
  const ua = navigator.userAgent;
  const iPadAsMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || iPadAsMac;
}

/** Date and time as shown across the admin page, e.g. "18 Dec, 10:00". */
export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
