# Lodge Website — Improvement Plan

**Status:** Demo complete, moving into fix/polish phase
**Date:** 28 July 2026

## Overview

The demo version of the lodge website is done. This document lays out the plan for the next round of work, in priority order: **contact info → interactivity → database → calendar → visual theme**.

---

## Priority 1: Update Contact Information (Testing/Automation)

**Goal:** Point all contact touchpoints to test credentials so we can safely run automation and QA against the live flow before switching to real business contacts.

- [ ] Replace all instances of the current contact email with `vambulame5@gmail.com`
  - Footer, contact page, booking confirmation emails, "Contact Us" forms, any `mailto:` links
- [ ] Replace all phone/WhatsApp numbers with `267 72109942`
  - Header/footer click-to-call links, WhatsApp chat button/deep links, booking confirmation SMS templates
- [ ] Search codebase for hardcoded contact strings (don't rely on one config file — check components, env vars, and seed/mock data)
- [ ] Confirm WhatsApp deep link format is correct (`https://wa.me/26772109942`)
- [ ] Note: this is a **temporary test configuration** — flag it clearly (e.g. `# TODO: swap to production contact before launch`) so it isn't forgotten before go-live

---

## Priority 2: Make the Website More Interactive

**Goal:** Move from a mostly static demo to a site that feels responsive and alive.

- [ ] Add clickable/hover states to icons (amenities, room features, gallery thumbnails)
- [ ] Add micro-interactions: button hover/press states, smooth transitions between sections
- [ ] Make room/gallery cards clickable → open detail view or lightbox instead of static images
- [ ] Add interactive components where useful:
  - Expandable FAQ/accordion sections
  - Interactive amenities checklist or map pins
  - Sticky/animated "Book Now" call-to-action
- [ ] Test interactivity on mobile (tap targets, no hover-only interactions)

---

## Priority 3: Fix the Supabase Database

**Goal:** Get the backend into a solid, reliable state before layering booking/calendar features on top.

- [ ] Audit current Supabase schema — tables, relationships, and constraints
- [ ] Fix broken/missing tables, columns, or foreign keys
- [ ] Review Row Level Security (RLS) policies — make sure public site only has the access it should
- [ ] Clean up or reseed test data
- [ ] Verify API keys/environment variables are correctly wired between frontend and Supabase
- [ ] Add basic error handling for failed queries (booking form, contact form, etc.)
- [ ] Document the schema (tables, purpose of each) for future reference

---

## Priority 4: Calendar for Available / Booked Slots

**Goal:** Give visitors a clear, live view of room availability.

- [ ] Design a calendar/date-picker UI showing:
  - Available dates (open for booking)
  - Booked/unavailable dates (visually distinct — greyed out or marked)
- [ ] Connect calendar to Supabase bookings table (real-time or on-load fetch)
- [ ] Handle edge cases: partial availability (some rooms free, others booked on same date), past dates, date range selection for multi-night stays
- [ ] Add booking action tied to selected available date(s)
- [ ] Test that a new booking correctly updates the calendar (no double-booking)

---

## Priority 5: Photo-Based Theme

**Goal:** Shift the visual design to be more photo-forward, so the lodge's appeal comes through visually rather than through text/layout alone.

- [ ] Source or prepare high-quality lodge photography (rooms, grounds, views, amenities)
- [ ] Redesign hero section with a full-width/full-bleed photo background
- [ ] Use photo-centered layouts for key sections (rooms, gallery, testimonials)
- [ ] Ensure text stays readable over photos (overlays, contrast adjustments)
- [ ] Optimize images for web (compression, responsive sizes, lazy loading) so photo-heavy design doesn't slow the site down

---

## Suggested Order of Work

1. **Contacts** — quick, low-risk, unblocks testing/automation immediately
2. **Interactivity** — improves demo feel without touching backend
3. **Supabase fixes** — foundational, needed before calendar work
4. **Calendar (availability/booking)** — depends on a solid database
5. **Photo-based theme** — larger visual overhaul, done last so it's applied to a stable, feature-complete site

---

*This plan can be adjusted as work progresses — treat priorities 3 and 4 as one connected phase since the calendar depends directly on the database fixes.*
