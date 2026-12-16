# WhatsApp alerts: setup

Add these lines to `.env.local` (and to Vercel, Settings > Environment Variables, for the live site). They are also the block to paste at the end of `.env.local.example`, which the remote tools could not edit.

```
# ---------------------------------------------------------------------------
# WhatsApp alerts to the lodge (optional)
#
# Sends a short WhatsApp message to one phone whenever a booking request or an
# enquiry arrives, and powers the "Send backlog to WhatsApp" button on /admin.
# Leave WHATSAPP_PROVIDER unset and nothing is sent; the site works the same.
#
# Messages carry first name and initial, dates, party size, package and a link
# to /admin. Guest emails, phone numbers and free-text messages are not sent.
#
# WHATSAPP_ALERTS_TO is the receiving phone. Any of these forms work:
# 72109942, 072109942, +267 72 109 942. Change it here and in Vercel to move
# alerts to the lodge's official number.
# ---------------------------------------------------------------------------
# WHATSAPP_PROVIDER=callmebot
# WHATSAPP_ALERTS_TO=+26772109942
# Option 1: CallMeBot (free, personal use only; good for testing)
#   1. Save CallMeBot's number (shown at callmebot.com/blog/free-api-whatsapp-messages)
#      in the receiving phone's contacts.
#   2. From that phone, WhatsApp it: I allow callmebot to send me messages
#   3. It replies with your API key. The key only works for that phone, so a
#      new receiving number needs a new key.
# CALLMEBOT_API_KEY=
# Option 2: Meta WhatsApp Cloud API (official; use this for the lodge's number)
#   1. developers.facebook.com → create an app → add the WhatsApp product.
#      It gives you a free test sending number; add the receiving phone as a
#      test recipient.
#   2. WhatsApp Manager → Message templates → create a Utility template, e.g.
#      name: booking_alert, language: English, body:
#        Xhabe website alert: {{1}}. Please check the admin page.
#      Wait for it to be approved.
#   3. Copy the Phone number ID and a permanent access token (System User).
#   Meta charges per template message sent outside a 24-hour chat window; see
#   Meta's WhatsApp pricing page for current rates.
# WHATSAPP_CLOUD_TOKEN=
# WHATSAPP_CLOUD_PHONE_NUMBER_ID=
# WHATSAPP_CLOUD_TEMPLATE=booking_alert
# WHATSAPP_CLOUD_TEMPLATE_LANG=en
# WHATSAPP_CLOUD_API_VERSION=v23.0
```
