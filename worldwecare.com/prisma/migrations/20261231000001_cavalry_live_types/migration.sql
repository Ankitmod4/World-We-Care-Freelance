-- Cavalry: the PDF's own categories as live categories (Rescue §3.1,
-- First Responders §3.2), so broadcasts can be found by what they show.
-- Each one copies its section's rules from the Rescue or First Responders
-- category: section, who may go live, safety notice, verified-only
-- donations, content warning default. Nothing existing changes. A slug
-- that already exists is left alone, and nothing is added for a section
-- whose main category is missing. Admins can rename or switch any of
-- them off under Admin -> Live -> Categories; the slugs are what the
-- Cavalry pages use to match a category to its tile (src/lib/cavalry.ts).

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_rescue_homeless', 'Homeless people', 'homeless-help', 'Shelter, outreach and a warm place for people sleeping rough.', '🏠', '#0ea5e9', 50, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'rescue' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'homeless-help' OR x.`id` = 'livecat_rescue_homeless');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_rescue_food', 'Food distribution', 'food-distribution', 'Food runs, food banks and community kitchens.', '🍲', '#f59e0b', 51, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'rescue' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'food-distribution' OR x.`id` = 'livecat_rescue_food');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_rescue_animals', 'Animal rescue', 'animal-rescue', 'Feeding and rescuing animals in distress.', '🐾', '#22c55e', 52, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'rescue' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'animal-rescue' OR x.`id` = 'livecat_rescue_animals');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_rescue_vulnerable', 'Vulnerable people and families', 'vulnerable-families', 'Support for older people, families and anyone struggling.', '🤝', '#a855f7', 53, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'rescue' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'vulnerable-families' OR x.`id` = 'livecat_rescue_vulnerable');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_disasters', 'Natural disasters', 'natural-disasters', 'Floods, storms, earthquakes and wildfires.', '🌪️', '#ef4444', 60, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'natural-disasters' OR x.`id` = 'livecat_fr_disasters');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_accidents', 'Accidents', 'accidents', 'Road and other accidents, and help for those involved.', '🚧', '#f97316', 61, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'accidents' OR x.`id` = 'livecat_fr_accidents');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_rescue_ops', 'Emergency rescue', 'emergency-rescue', 'Search and rescue and other emergency operations.', '🛟', '#0ea5e9', 62, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'emergency-rescue' OR x.`id` = 'livecat_fr_rescue_ops');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_animals', 'Animal emergencies', 'animal-emergencies', 'Animals trapped, injured or in danger.', '🐾', '#22c55e', 63, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'animal-emergencies' OR x.`id` = 'livecat_fr_animals');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_safety', 'Community safety', 'community-safety', 'Hazards and risks in the community.', '🛡️', '#14b8a6', 64, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'community-safety' OR x.`id` = 'livecat_fr_safety');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_crime', 'Street crime and gangs', 'street-crime', 'Documented from a safe distance only. Never confront anyone.', '🚨', '#dc2626', 65, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'street-crime' OR x.`id` = 'livecat_fr_crime');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_corruption', 'Corruption', 'corruption', 'Corruption and public accountability.', '⚖️', '#64748b', 66, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'corruption' OR x.`id` = 'livecat_fr_corruption');

INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `sensitiveDefault`, `createdAt`, `updatedAt`)
SELECT 'livecat_fr_awareness', 'Emergency awareness', 'emergency-awareness', 'Warnings and public updates people need to know.', '📢', '#eab308', 67, p.`isActive`, p.`section`, p.`broadcastRule`, p.`safetyNotice`, p.`donationsVerifiedOnly`, p.`sensitiveDefault`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `live_categories` p
WHERE p.`slug` = 'first-responders' AND p.`section` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `live_categories` x WHERE x.`slug` = 'emergency-awareness' OR x.`id` = 'livecat_fr_awareness');
