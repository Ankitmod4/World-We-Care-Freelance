-- Date of birth asked at sign-up, only to refuse under-18s. Older accounts leave it empty.
ALTER TABLE `users` ADD COLUMN `dateOfBirth` DATE NULL;
