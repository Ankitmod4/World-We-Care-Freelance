-- "Top rated" sorts by the average rating, kept next to the count and sum.
ALTER TABLE `courses` ADD COLUMN `ratingAvg` DOUBLE NOT NULL DEFAULT 0;

CREATE INDEX `courses_status_ratingAvg_idx` ON `courses`(`status`, `ratingAvg`);

UPDATE `courses` SET `ratingAvg` = `ratingSum` / `ratingCount` WHERE `ratingCount` > 0;

-- The Rescue Admin reviews volunteer groups: give the built-in role the Groups permission.
UPDATE `admin_team_roles`
SET `permissions` = JSON_ARRAY_APPEND(`permissions`, '$', 'community.groups')
WHERE `id` = 'role_rescue_admin'
  AND NOT JSON_CONTAINS(`permissions`, '"community.groups"');
