-- Comment replies, deleting a conversation for yourself, private profiles and who can message you,
-- reports on class chat and groups, Elderly Care places, affiliation proof, gifts towards rescue requests.
-- AlterTable
ALTER TABLE `content_comment_reports` MODIFY `kind` ENUM('ARTICLE_COMMENT', 'CLIP_COMMENT', 'GRATITUDE_COMMENT', 'MEMBER', 'DIRECT_MESSAGE', 'GRATITUDE_POST', 'EVENT', 'PETITION', 'CAMPAIGN', 'TOWN_HERO', 'LIVE_STREAM', 'LIVE_COMMENT', 'CLASS_MESSAGE', 'GROUP') NOT NULL;

-- AlterTable
ALTER TABLE `conversation_participants` ADD COLUMN `clearedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `donations` ADD COLUMN `aidRequestId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `places` MODIFY `type` ENUM('RECOVERY_PROGRAM', 'CLINIC', 'COUNSELLING', 'CHURCH', 'FOOD_BANK', 'ANIMAL_SHELTER', 'SHELTER', 'COMMUNITY_CENTRE', 'DONATING_BUSINESS', 'ELDERLY_CARE', 'OTHER') NOT NULL DEFAULT 'OTHER';

-- AlterTable
ALTER TABLE `post_comments` ADD COLUMN `parentId` VARCHAR(191) NULL,
    ADD COLUMN `replyCount` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `messagePolicy` ENUM('EVERYONE', 'FOLLOWING', 'NOBODY') NOT NULL DEFAULT 'EVERYONE',
    ADD COLUMN `privateProfile` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `verification_documents` MODIFY `type` ENUM('ID', 'QUALIFICATION', 'EXPERIENCE', 'BACKGROUND_CHECK', 'ORGANIZATION_PROOF', 'AFFILIATION_PROOF', 'OTHER') NOT NULL;

-- CreateIndex
CREATE INDEX `donations_aidRequestId_idx` ON `donations`(`aidRequestId`);

-- CreateIndex
CREATE INDEX `post_comments_parentId_createdAt_idx` ON `post_comments`(`parentId`, `createdAt`);

-- AddForeignKey
ALTER TABLE `post_comments` ADD CONSTRAINT `post_comments_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `post_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Elderly Care as a campaign category (skipped when one with this slug exists).
INSERT INTO `campaign_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `createdAt`, `updatedAt`)
SELECT 'cat_elderly_care', 'Elderly Care', 'elderly-care', 'Company, care and support for older people.', '🧓', '#a855f7',
  -- Same place as "Something else" if there is one; ties sort by name, so it comes just before it.
  COALESCE((SELECT `c`.`sortOrder` FROM (SELECT `sortOrder` FROM `campaign_categories` WHERE `slug` = 'something-else') AS `c`), 90),
  true, NOW(3), NOW(3)
WHERE NOT EXISTS (SELECT 1 FROM `campaign_categories` WHERE `slug` = 'elderly-care');
