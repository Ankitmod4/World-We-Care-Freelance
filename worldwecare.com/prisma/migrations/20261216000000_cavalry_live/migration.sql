-- Cavalry, part 1 (requirement: Live Streaming - Rescue and First Responders
-- categories; Cavalry review). Live categories get a Cavalry section, a rule
-- on who may broadcast, a safety notice, and "donations to verified only".
-- Nothing existing changes: every current category stays ANYONE, no section.

-- AlterTable
ALTER TABLE `live_categories` ADD COLUMN `broadcastRule` ENUM('ANYONE', 'VERIFIED', 'VERIFIED_RESPONDER', 'VERIFIED_RESPONDER_OR_ORGANIZATION', 'VERIFIED_ORGANIZATION') NOT NULL DEFAULT 'ANYONE',
    ADD COLUMN `donationsVerifiedOnly` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `safetyNotice` TEXT NULL,
    ADD COLUMN `section` ENUM('RESCUE', 'FIRST_RESPONDERS') NULL;

-- The two Cavalry categories (questions 3.2, 3.3 and 3.5, our suggestions):
-- anyone may stream Rescue, only verified responders may stream First
-- Responders, and donations in both go only to verified members and
-- organisations. Created only if no category already has the slug; an
-- existing one with that slug is given its section and rules instead.
INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `createdAt`, `updatedAt`)
SELECT 'livecat_rescue', 'Rescue', 'rescue',
  'Helping people and animals in need: food runs, shelters, rescues, community care.',
  '🛟', '#0ea5e9', 5, true, 'RESCUE', 'ANYONE',
  'Show the work, not the people. Ask before filming anyone, never show a child''s face or anyone''s address, and don''t film people at their lowest without their consent. If someone is in danger, call the local emergency number first.',
  true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `live_categories` WHERE `slug` = 'rescue');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `createdAt`, `updatedAt`)
SELECT 'livecat_first_responders', 'First Responders', 'first-responders',
  'Verified responders reporting from disasters, accidents and emergencies.',
  '🚑', '#ef4444', 6, true, 'FIRST_RESPONDERS', 'VERIFIED_RESPONDER',
  'Call the emergency services before you go live and follow their instructions. Never enter a dangerous place or confront anyone to get footage, and don''t show victims'' faces or injuries close up. Only verified first responders can broadcast here.',
  true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `live_categories` WHERE `slug` = 'first-responders');

UPDATE `live_categories` SET `section` = 'RESCUE', `donationsVerifiedOnly` = true
WHERE `slug` = 'rescue' AND `section` IS NULL;
UPDATE `live_categories` SET `section` = 'FIRST_RESPONDERS', `broadcastRule` = 'VERIFIED_RESPONDER', `donationsVerifiedOnly` = true
WHERE `slug` = 'first-responders' AND `section` IS NULL;
