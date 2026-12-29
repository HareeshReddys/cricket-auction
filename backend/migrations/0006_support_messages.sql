CREATE TABLE support_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  sender_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read')),
  created_at TEXT NOT NULL
);
CREATE INDEX support_sender_time ON support_messages(sender_key,created_at);
CREATE INDEX support_created ON support_messages(created_at);
