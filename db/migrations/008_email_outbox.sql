-- 008: Email outbox (alerts to SRCA staff about inquiries).
-- Run once with: npm run db:migrate
--
-- Emails are queued here first, then sent in the background with retries, so a slow or
-- failing email service can never lose an inquiry or slow down the contact form.
-- (No automatic emails go to the public: staff reply themselves.)
CREATE TABLE IF NOT EXISTS email_outbox (
  email_id     SERIAL PRIMARY KEY,
  inquiry_id   INT REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  kind         VARCHAR(20) NOT NULL CHECK (kind IN ('new_inquiry','assigned')),
  to_email     VARCHAR(160) NOT NULL,
  subject      VARCHAR(200) NOT NULL,
  body_text    TEXT NOT NULL,
  status       VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  tries        INT NOT NULL DEFAULT 0,
  last_error   VARCHAR(300),
  message_id   VARCHAR(200),           -- the email service's ID once sent
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_email_outbox_pending ON email_outbox(status, created_at);
CREATE INDEX IF NOT EXISTS idx_email_outbox_inquiry ON email_outbox(inquiry_id);
