-- Admin sessions can be revoked: cookies issued before this moment stop working.
ALTER TABLE `admin_users` ADD COLUMN `sessionsValidFrom` DATETIME(3) NULL;
