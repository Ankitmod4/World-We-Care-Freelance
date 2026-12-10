-- Profile background: the preset shown behind a member's profile header when they have no cover photo.
ALTER TABLE `users` ADD COLUMN `profileBackground` VARCHAR(40) NULL;
