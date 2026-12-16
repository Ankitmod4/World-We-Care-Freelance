-- Requirements audit: alerts for new urgent help requests and incidents
-- (admin notification type), and the Cavalry participation policy
-- acceptance date on members. Additive only.

-- AlterTable
ALTER TABLE `admin_notifications` MODIFY `type` ENUM('USER_SIGNED_UP', 'USER_EMAIL_VERIFIED', 'USER_BANNED', 'USER_DELETED', 'POST_REPORTED', 'POST_REMOVED', 'CONFESSION_PENDING', 'EVENT_PENDING', 'PLACE_PENDING', 'PLACE_REPORTED', 'PETITION_PENDING', 'CAMPAIGN_PENDING', 'VERIFICATION_PENDING', 'CONFESSION_REPORTED', 'AID_REQUEST_PENDING', 'AID_REQUEST_REPORTED', 'COURSE_PENDING', 'SUPPORT_TICKET', 'SUSPICIOUS_ACTIVITY', 'GROUP_PENDING', 'AID_REQUEST_NEW') NOT NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `cavalryPolicyAcceptedAt` DATETIME(3) NULL;

