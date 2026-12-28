-- Align the Cloudflare D1 support inbox with the fields already used by the Worker.
-- This migration is intentionally separate from the legacy PostgreSQL migrations.

ALTER TABLE support_threads ADD COLUMN last_message_preview TEXT;
ALTER TABLE support_threads ADD COLUMN last_sender_role TEXT;
ALTER TABLE support_threads ADD COLUMN last_message_at TEXT;
ALTER TABLE support_threads ADD COLUMN is_user_unread INTEGER NOT NULL DEFAULT 0;
ALTER TABLE support_threads ADD COLUMN deleted_by_admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE support_threads ADD COLUMN expires_at TEXT;

CREATE TABLE support_ticket_rejections (
  thread_id TEXT NOT NULL REFERENCES support_threads(id) ON DELETE CASCADE,
  admin_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (thread_id, admin_user_id)
);

CREATE INDEX idx_support_ticket_rejections_admin
  ON support_ticket_rejections(admin_user_id, thread_id);

CREATE INDEX idx_support_threads_assigned_status
  ON support_threads(assigned_admin_user_id, status, updated_at);

-- Backfill the inbox preview and timestamps from existing messages.
UPDATE support_threads
SET
  last_message_preview = (
    SELECT substr(m.message, 1, 500)
    FROM support_messages m
    WHERE m.thread_id = support_threads.id
    ORDER BY m.created_at DESC
    LIMIT 1
  ),
  last_sender_role = (
    SELECT m.sender_role
    FROM support_messages m
    WHERE m.thread_id = support_threads.id
    ORDER BY m.created_at DESC
    LIMIT 1
  ),
  last_message_at = (
    SELECT m.created_at
    FROM support_messages m
    WHERE m.thread_id = support_threads.id
    ORDER BY m.created_at DESC
    LIMIT 1
  ),
  expires_at = COALESCE(expires_at, datetime(created_at, '+30 days'))
WHERE EXISTS (
  SELECT 1 FROM support_messages m WHERE m.thread_id = support_threads.id
);
