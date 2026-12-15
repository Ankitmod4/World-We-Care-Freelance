-- A verified first responder's "Available now" switch (First Responders
-- page). Stores until when; null or past means not available.
ALTER TABLE `users` ADD COLUMN `responderAvailableUntil` DATETIME(3) NULL;
