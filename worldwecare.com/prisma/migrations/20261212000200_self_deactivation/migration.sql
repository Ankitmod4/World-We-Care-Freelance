-- Members who deactivated their own account can turn it back on by signing in.
ALTER TABLE `users` ADD COLUMN `selfDeactivatedAt` DATETIME(3) NULL;
