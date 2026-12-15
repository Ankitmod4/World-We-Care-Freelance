-- Admin → Groups: the new "Manage groups" permission (community.groups)
-- for the built-in roles that already moderate the community. Super
-- Admins have everything. No table changes.
UPDATE `admin_team_roles`
SET `permissions` = JSON_ARRAY_APPEND(`permissions`, '$', 'community.groups')
WHERE `id` IN ('role_general_admin', 'role_general_moderator', 'role_community_moderator')
  AND NOT JSON_CONTAINS(`permissions`, '"community.groups"');
