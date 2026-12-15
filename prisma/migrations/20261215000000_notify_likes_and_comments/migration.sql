-- Notifications for likes and comments.
--
-- Until now the bell knew about following and nothing else: liking somebody's
-- review, or commenting on it, told them nothing at all.
--
-- `ADD VALUE` is safe inside the transaction Prisma wraps a migration in
-- (Postgres 12+) as long as the new value is not *used* in the same
-- transaction. Nothing below writes a row, so it is not.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'LIKE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMMENT';

-- What the notification is about. Exactly one is set for LIKE and COMMENT;
-- both stay null for FOLLOW and FRIEND, which are about the actor alone.
ALTER TABLE "Notification" ADD COLUMN "logEntryId" TEXT;
ALTER TABLE "Notification" ADD COLUMN "listId" TEXT;

-- ON DELETE CASCADE is the point of using real foreign keys here rather than
-- one opaque id: deleting a review or a list takes its notifications with it,
-- so the bell can never offer a link to something that is gone.
ALTER TABLE "Notification"
  ADD CONSTRAINT "Notification_logEntryId_fkey"
  FOREIGN KEY ("logEntryId") REFERENCES "LogEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification"
  ADD CONSTRAINT "Notification_listId_fkey"
  FOREIGN KEY ("listId") REFERENCES "List"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Without these the cascade scans every notification to delete one review's.
CREATE INDEX "Notification_logEntryId_idx" ON "Notification"("logEntryId");
CREATE INDEX "Notification_listId_idx" ON "Notification"("listId");
