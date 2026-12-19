-- ============================================================================
-- Replies to website enquiries, written in /admin.
--
-- One row per reply staff write in the dashboard. The site sends nothing
-- itself: the row records what was handed to Gmail or WhatsApp, not that the
-- message was delivered.
--
-- Holds guest correspondence, so like `bookings` and `enquiries` it is reached
-- only through route handlers using the service role key. RLS is on with no
-- policies, and the default public grants are removed as well.
-- ============================================================================
create table if not exists enquiry_replies (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references enquiries (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  message text not null check (char_length(message) between 1 and 3000),
  created_at timestamptz not null default now()
);

create index if not exists enquiry_replies_enquiry_idx
  on enquiry_replies (enquiry_id, created_at);

alter table enquiry_replies enable row level security;
revoke all on enquiry_replies from anon, authenticated;
