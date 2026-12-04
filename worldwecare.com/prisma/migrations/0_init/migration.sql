-- CreateTable
CREATE TABLE `admin_users` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `displayName` VARCHAR(191) NOT NULL,
    `role` ENUM('OWNER', 'ADMIN', 'MODERATOR') NOT NULL DEFAULT 'ADMIN',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admin_users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `displayName` VARCHAR(191) NOT NULL,
    `avatarUrl` VARCHAR(191) NULL,
    `coverUrl` VARCHAR(191) NULL,
    `bio` TEXT NULL,
    `location` VARCHAR(191) NULL,
    `anonymousByDefault` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `bannedAt` DATETIME(3) NULL,
    `followerCount` INTEGER NOT NULL DEFAULT 0,
    `banReason` TEXT NULL,
    `emailVerifiedAt` DATETIME(3) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `countryId` VARCHAR(191) NULL,
    `termsAcceptedAt` DATETIME(3) NULL,
    `canStream` BOOLEAN NOT NULL DEFAULT true,
    `colorThemeId` VARCHAR(32) NULL,
    `appearanceMode` VARCHAR(8) NULL,
    `brandTone` INTEGER NOT NULL DEFAULT 2,
    `pendingEmail` VARCHAR(191) NULL,
    `sessionsValidFrom` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `digestEnabled` BOOLEAN NOT NULL DEFAULT false,
    `digestHour` INTEGER NOT NULL DEFAULT 8,
    `timezone` VARCHAR(64) NULL,
    `digestLastSentOn` DATE NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_isActive_bannedAt_idx`(`isActive`, `bannedAt`),
    INDEX `users_email_idx`(`email`),
    INDEX `users_countryId_idx`(`countryId`),
    INDEX `users_isActive_bannedAt_followerCount_idx`(`isActive`, `bannedAt`, `followerCount`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `token` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `purpose` ENUM('EMAIL_CHANGE', 'EMAIL_CONFIRM', 'PASSWORD_RESET') NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `verification_tokens_token_key`(`token`),
    INDEX `verification_tokens_userId_purpose_idx`(`userId`, `purpose`),
    INDEX `verification_tokens_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_activities` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('SIGNED_UP', 'SIGNED_IN', 'SIGN_IN_FAILED', 'EMAIL_VERIFIED', 'PASSWORD_CHANGED', 'PROFILE_UPDATED', 'ADMIN_ACTION') NOT NULL,
    `message` VARCHAR(191) NOT NULL,
    `meta` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_activities_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `user_activities_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admin_action_logs` (
    `id` VARCHAR(191) NOT NULL,
    `adminId` VARCHAR(191) NOT NULL,
    `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED') NOT NULL,
    `targetUserId` VARCHAR(191) NULL,
    `meta` JSON NULL,
    `reason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `admin_action_logs_adminId_createdAt_idx`(`adminId`, `createdAt`),
    INDEX `admin_action_logs_targetUserId_createdAt_idx`(`targetUserId`, `createdAt`),
    INDEX `admin_action_logs_action_idx`(`action`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admin_notifications` (
    `id` VARCHAR(191) NOT NULL,
    `adminId` VARCHAR(191) NOT NULL,
    `type` ENUM('USER_SIGNED_UP', 'USER_EMAIL_VERIFIED', 'USER_BANNED', 'USER_DELETED', 'POST_REPORTED', 'POST_REMOVED', 'CONFESSION_PENDING', 'EVENT_PENDING', 'PLACE_PENDING', 'PLACE_REPORTED', 'PETITION_PENDING', 'CAMPAIGN_PENDING') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `message` TEXT NULL,
    `actionUrl` VARCHAR(191) NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `admin_notifications_adminId_readAt_createdAt_idx`(`adminId`, `readAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `posts` (
    `id` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `images` JSON NULL,
    `video` JSON NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PUBLISHED', 'PENDING', 'REMOVED', 'DRAFT') NOT NULL DEFAULT 'PUBLISHED',
    `removedReason` TEXT NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `commentCount` INTEGER NOT NULL DEFAULT 0,
    `saveCount` INTEGER NOT NULL DEFAULT 0,
    `reportCount` INTEGER NOT NULL DEFAULT 0,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `featuredAt` DATETIME(3) NULL,
    `countryId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `editedAt` DATETIME(3) NULL,

    INDEX `posts_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `posts_authorId_createdAt_idx`(`authorId`, `createdAt`),
    INDEX `posts_countryId_status_createdAt_idx`(`countryId`, `status`, `createdAt`),
    INDEX `posts_isFeatured_featuredAt_idx`(`isFeatured`, `featuredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `post_comments` (
    `id` VARCHAR(191) NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PUBLISHED', 'PENDING', 'REMOVED', 'DRAFT') NOT NULL DEFAULT 'PUBLISHED',
    `removedReason` TEXT NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `reportCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `editedAt` DATETIME(3) NULL,

    INDEX `post_comments_postId_createdAt_idx`(`postId`, `createdAt`),
    INDEX `post_comments_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `post_likes` (
    `postId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `post_likes_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`postId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `post_saves` (
    `postId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `post_saves_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`postId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `content_comment_reports` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('ARTICLE_COMMENT', 'CLIP_COMMENT', 'GRATITUDE_COMMENT') NOT NULL,
    `commentId` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NULL,
    `reason` ENUM('SPAM', 'HARASSMENT', 'HATE_SPEECH', 'SELF_HARM', 'ADULT_CONTENT', 'MISINFORMATION', 'OFF_TOPIC', 'OTHER') NOT NULL,
    `notes` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolution` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `openKey` VARCHAR(191) NULL,

    INDEX `content_comment_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `content_comment_reports_kind_commentId_idx`(`kind`, `commentId`),
    UNIQUE INDEX `content_comment_reports_reporterId_openKey_key`(`reporterId`, `openKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `post_reports` (
    `id` VARCHAR(191) NOT NULL,
    `targetType` ENUM('POST', 'COMMENT') NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `commentId` VARCHAR(191) NULL,
    `reporterId` VARCHAR(191) NULL,
    `reason` ENUM('SPAM', 'HARASSMENT', 'HATE_SPEECH', 'SELF_HARM', 'ADULT_CONTENT', 'MISINFORMATION', 'OFF_TOPIC', 'OTHER') NOT NULL,
    `notes` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolution` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `openKey` VARCHAR(191) NULL,

    INDEX `post_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `post_reports_postId_idx`(`postId`),
    INDEX `post_reports_targetType_status_createdAt_idx`(`targetType`, `status`, `createdAt`),
    INDEX `post_reports_reporterId_createdAt_idx`(`reporterId`, `createdAt`),
    UNIQUE INDEX `post_reports_reporterId_openKey_key`(`reporterId`, `openKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `regions` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `regions_slug_key`(`slug`),
    UNIQUE INDEX `regions_code_key`(`code`),
    INDEX `regions_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_regions` (
    `id` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sub_regions_slug_key`(`slug`),
    UNIQUE INDEX `sub_regions_code_key`(`code`),
    INDEX `sub_regions_regionId_sortOrder_idx`(`regionId`, `sortOrder`),
    INDEX `sub_regions_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `countries` (
    `id` VARCHAR(191) NOT NULL,
    `subRegionId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `code3` VARCHAR(191) NULL,
    `numericCode` VARCHAR(191) NULL,
    `flagUrl` TEXT NULL,
    `emojiFlag` VARCHAR(191) NULL,
    `phoneCode` VARCHAR(191) NULL,
    `currency` VARCHAR(191) NULL,
    `language` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `countries_slug_key`(`slug`),
    UNIQUE INDEX `countries_code_key`(`code`),
    UNIQUE INDEX `countries_code3_key`(`code3`),
    INDEX `countries_subRegionId_name_idx`(`subRegionId`, `name`),
    INDEX `countries_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `states` (
    `id` VARCHAR(191) NOT NULL,
    `countryId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `capital` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `states_countryId_name_idx`(`countryId`, `name`),
    INDEX `states_isActive_idx`(`isActive`),
    UNIQUE INDEX `states_countryId_slug_key`(`countryId`, `slug`),
    UNIQUE INDEX `states_countryId_code_key`(`countryId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `locales` (
    `code` VARCHAR(16) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `nativeName` VARCHAR(80) NOT NULL,
    `direction` ENUM('LTR', 'RTL') NOT NULL DEFAULT 'LTR',
    `isEnabled` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `locales_isEnabled_sortOrder_idx`(`isEnabled`, `sortOrder`),
    PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `translation_strings` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(200) NOT NULL,
    `english` TEXT NOT NULL,
    `sourceHash` VARCHAR(64) NOT NULL,
    `context` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `translation_strings_key_key`(`key`),
    INDEX `translation_strings_key_idx`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `translations` (
    `id` VARCHAR(191) NOT NULL,
    `stringId` VARCHAR(191) NOT NULL,
    `localeCode` VARCHAR(191) NOT NULL,
    `value` TEXT NOT NULL,
    `source` ENUM('GOOGLE', 'HUMAN') NOT NULL DEFAULT 'GOOGLE',
    `sourceHash` VARCHAR(64) NOT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedByAdminId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `translations_localeCode_source_idx`(`localeCode`, `source`),
    UNIQUE INDEX `translations_stringId_localeCode_key`(`stringId`, `localeCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `content_translations` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(24) NOT NULL,
    `refId` VARCHAR(64) NOT NULL,
    `field` VARCHAR(24) NOT NULL,
    `localeCode` VARCHAR(16) NOT NULL,
    `sourceHash` VARCHAR(64) NOT NULL,
    `value` TEXT NOT NULL,
    `detected` VARCHAR(16) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `content_translations_localeCode_idx`(`localeCode`),
    UNIQUE INDEX `content_translations_kind_refId_field_localeCode_key`(`kind`, `refId`, `field`, `localeCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_settings` (
    `key` VARCHAR(191) NOT NULL,
    `group` VARCHAR(191) NOT NULL,
    `value` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `platform_settings_group_idx`(`group`),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_quotes` (
    `id` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `attribution` TEXT NULL,
    `displayDate` DATE NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `daily_quotes_displayDate_key`(`displayDate`),
    INDEX `daily_quotes_isActive_displayDate_idx`(`isActive`, `displayDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_questions` (
    `id` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `displayDate` DATE NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `daily_questions_displayDate_key`(`displayDate`),
    INDEX `daily_questions_isActive_displayDate_idx`(`isActive`, `displayDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_reflections` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `sharedPostId` VARCHAR(191) NULL,
    `sharedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `daily_reflections_questionId_idx`(`questionId`),
    INDEX `daily_reflections_userId_createdAt_idx`(`userId`, `createdAt`),
    UNIQUE INDEX `daily_reflections_userId_questionId_key`(`userId`, `questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_streaks` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('SOBER', 'MEDITATION', 'VOLUNTEERING', 'JOURNALING', 'CUSTOM') NOT NULL,
    `label` VARCHAR(80) NULL,
    `startedOn` DATE NOT NULL,
    `isPublic` BOOLEAN NOT NULL DEFAULT true,
    `bestDays` INTEGER NOT NULL DEFAULT 0,
    `resetCount` INTEGER NOT NULL DEFAULT 0,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `user_streaks_userId_archivedAt_idx`(`userId`, `archivedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_badges` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(60) NOT NULL,
    `earnedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_badges_userId_earnedAt_idx`(`userId`, `earnedAt`),
    UNIQUE INDEX `user_badges_userId_slug_key`(`userId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_templates` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `subject` VARCHAR(191) NOT NULL,
    `previewText` VARCHAR(191) NULL,
    `htmlBody` LONGTEXT NOT NULL,
    `textBody` TEXT NULL,
    `variables` JSON NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `email_templates_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_logs` (
    `id` VARCHAR(191) NOT NULL,
    `templateSlug` VARCHAR(191) NULL,
    `toEmail` VARCHAR(191) NOT NULL,
    `fromEmail` VARCHAR(191) NOT NULL,
    `subject` VARCHAR(191) NOT NULL,
    `status` ENUM('QUEUED', 'SENT', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `providerId` VARCHAR(191) NULL,
    `errorMessage` TEXT NULL,
    `sentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `email_logs_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `email_logs_toEmail_idx`(`toEmail`),
    INDEX `email_logs_templateSlug_idx`(`templateSlug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `emoji` VARCHAR(8) NULL,
    `color` VARCHAR(9) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `campaign_categories_slug_key`(`slug`),
    INDEX `campaign_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `petition_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `emoji` VARCHAR(8) NULL,
    `color` VARCHAR(9) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `petition_categories_slug_key`(`slug`),
    INDEX `petition_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `petitions` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(400) NULL,
    `body` TEXT NOT NULL,
    `coverUrl` VARCHAR(191) NULL,
    `photos` JSON NULL,
    `video` JSON NULL,
    `target` VARCHAR(200) NOT NULL,
    `goal` INTEGER NULL,
    `countryId` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CLOSED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedBy` VARCHAR(191) NULL,
    `closesAt` DATETIME(3) NULL,
    `creatorUserId` VARCHAR(191) NULL,
    `creatorNameSnapshot` VARCHAR(120) NOT NULL,
    `creatorAvatarSnapshot` VARCHAR(191) NULL,
    `createdByAdminId` VARCHAR(191) NULL,
    `signatureCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `reactionCount` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `petitions_slug_key`(`slug`),
    INDEX `petitions_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `petitions_countryId_status_createdAt_idx`(`countryId`, `status`, `createdAt`),
    INDEX `petitions_categoryId_status_createdAt_idx`(`categoryId`, `status`, `createdAt`),
    INDEX `petitions_creatorUserId_idx`(`creatorUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `petition_signatures` (
    `petitionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `nameSnapshot` VARCHAR(120) NOT NULL,
    `avatarSnapshot` VARCHAR(191) NULL,
    `comment` VARCHAR(400) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `petition_signatures_petitionId_createdAt_idx`(`petitionId`, `createdAt`),
    INDEX `petition_signatures_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`petitionId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `petition_reactions` (
    `petitionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `petition_reactions_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`petitionId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `chat_categories_slug_key`(`slug`),
    INDEX `chat_categories_sortOrder_idx`(`sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_rooms` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `tier` ENUM('PUBLIC', 'SUPPORT', 'CRISIS', 'CAVALRY') NOT NULL DEFAULT 'PUBLIC',
    `status` ENUM('ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
    `categoryId` VARCHAR(191) NULL,
    `countryId` VARCHAR(191) NULL,
    `emoji` VARCHAR(191) NULL,
    `color` VARCHAR(191) NULL,
    `allowAnonymous` BOOLEAN NOT NULL DEFAULT true,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `slowModeSeconds` INTEGER NOT NULL DEFAULT 0,
    `rulesText` TEXT NULL,
    `memberCount` INTEGER NOT NULL DEFAULT 0,
    `messageCount` INTEGER NOT NULL DEFAULT 0,
    `eventId` VARCHAR(191) NULL,
    `placeId` VARCHAR(191) NULL,
    `createdByAdminId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `chat_rooms_slug_key`(`slug`),
    UNIQUE INDEX `chat_rooms_eventId_key`(`eventId`),
    UNIQUE INDEX `chat_rooms_placeId_key`(`placeId`),
    INDEX `chat_rooms_status_tier_idx`(`status`, `tier`),
    INDEX `chat_rooms_categoryId_sortOrder_idx`(`categoryId`, `sortOrder`),
    INDEX `chat_rooms_countryId_idx`(`countryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_memberships` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `userName` VARCHAR(191) NOT NULL,
    `userAvatar` VARCHAR(191) NULL,
    `role` ENUM('MEMBER', 'MODERATOR') NOT NULL DEFAULT 'MEMBER',
    `status` ENUM('PENDING', 'ACTIVE', 'BANNED') NOT NULL DEFAULT 'ACTIVE',
    `firstPostApproved` BOOLEAN NOT NULL DEFAULT false,
    `bannedReason` TEXT NULL,
    `lastReadAt` DATETIME(3) NULL,
    `lastPostAt` DATETIME(3) NULL,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_memberships_userId_idx`(`userId`),
    INDEX `chat_memberships_roomId_status_idx`(`roomId`, `status`),
    UNIQUE INDEX `chat_memberships_roomId_userId_key`(`roomId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_messages` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PUBLISHED', 'PENDING', 'REMOVED') NOT NULL DEFAULT 'PUBLISHED',
    `removedReason` TEXT NULL,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `editedAt` DATETIME(3) NULL,
    `reportCount` INTEGER NOT NULL DEFAULT 0,
    `attachments` JSON NULL,
    `replyToId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_messages_roomId_status_createdAt_idx`(`roomId`, `status`, `createdAt`),
    INDEX `chat_messages_roomId_isPinned_idx`(`roomId`, `isPinned`),
    INDEX `chat_messages_roomId_authorId_createdAt_idx`(`roomId`, `authorId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_message_reactions` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `emoji` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_message_reactions_messageId_idx`(`messageId`),
    UNIQUE INDEX `chat_message_reactions_messageId_userId_emoji_key`(`messageId`, `userId`, `emoji`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_message_reports` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NULL,
    `reason` ENUM('SPAM', 'HARASSMENT', 'HATE_SPEECH', 'SELF_HARM', 'ADULT_CONTENT', 'MISINFORMATION', 'OFF_TOPIC', 'OTHER') NOT NULL,
    `notes` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `openMessageId` VARCHAR(191) NULL,

    INDEX `chat_message_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `chat_message_reports_roomId_status_idx`(`roomId`, `status`),
    UNIQUE INDEX `chat_message_reports_reporterId_openMessageId_key`(`reporterId`, `openMessageId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_blocks` (
    `id` VARCHAR(191) NOT NULL,
    `blockerId` VARCHAR(191) NOT NULL,
    `blockedId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_blocks_blockerId_idx`(`blockerId`),
    UNIQUE INDEX `user_blocks_blockerId_blockedId_key`(`blockerId`, `blockedId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_follows` (
    `id` VARCHAR(191) NOT NULL,
    `followerId` VARCHAR(191) NOT NULL,
    `followingId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_follows_followerId_idx`(`followerId`),
    INDEX `user_follows_followingId_idx`(`followingId`),
    UNIQUE INDEX `user_follows_followerId_followingId_key`(`followerId`, `followingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_notifications` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('CHAT_REPLY', 'CHAT_MENTION', 'CHAT_REACTION', 'CRISIS_ALERT', 'POST_LIKE', 'POST_COMMENT', 'FOLLOW', 'DIRECT_MESSAGE', 'EVENT_APPROVED', 'EVENT_REJECTED', 'EVENT_CANCELLED', 'PLACE_APPROVED', 'PLACE_REJECTED', 'PETITION_APPROVED', 'PETITION_REJECTED', 'CAMPAIGN_APPROVED', 'CAMPAIGN_REJECTED', 'DONATION_RECEIVED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'TOWN_HERO_APPROVED', 'TOWN_HERO_REJECTED', 'SYSTEM') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `body` TEXT NULL,
    `actionUrl` VARCHAR(191) NULL,
    `isRead` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_notifications_userId_isRead_createdAt_idx`(`userId`, `isRead`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `device_push_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `platform` VARCHAR(16) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `device_push_tokens_token_key`(`token`),
    INDEX `device_push_tokens_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `confession_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `emoji` VARCHAR(8) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `confession_categories_slug_key`(`slug`),
    INDEX `confession_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `confessions` (
    `id` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `imageUrl` VARCHAR(191) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT true,
    `video` JSON NULL,
    `categoryId` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedBy` VARCHAR(191) NULL,
    `supportCount` INTEGER NOT NULL DEFAULT 0,
    `commentCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `confessions_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `confessions_createdAt_id_idx`(`createdAt`, `id`),
    INDEX `confessions_authorId_idx`(`authorId`),
    INDEX `confessions_status_categoryId_createdAt_idx`(`status`, `categoryId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `confession_supports` (
    `id` VARCHAR(191) NOT NULL,
    `confessionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `confession_supports_userId_idx`(`userId`),
    UNIQUE INDEX `confession_supports_confessionId_userId_key`(`confessionId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `confession_comments` (
    `id` VARCHAR(191) NOT NULL,
    `confessionId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `parentId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `confession_comments_confessionId_createdAt_idx`(`confessionId`, `createdAt`),
    INDEX `confession_comments_parentId_createdAt_idx`(`parentId`, `createdAt`),
    INDEX `confession_comments_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gratitude_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `emoji` VARCHAR(8) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `gratitude_categories_slug_key`(`slug`),
    INDEX `gratitude_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gratitude_entries` (
    `id` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `imageUrl` VARCHAR(191) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `video` JSON NULL,
    `categoryId` VARCHAR(191) NULL,
    `heartCount` INTEGER NOT NULL DEFAULT 0,
    `commentCount` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedBy` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `gratitude_entries_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `gratitude_entries_createdAt_id_idx`(`createdAt`, `id`),
    INDEX `gratitude_entries_authorId_idx`(`authorId`),
    INDEX `gratitude_entries_status_categoryId_createdAt_idx`(`status`, `categoryId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gratitude_comments` (
    `id` VARCHAR(191) NOT NULL,
    `entryId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `parentId` VARCHAR(191) NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `gratitude_comments_entryId_createdAt_idx`(`entryId`, `createdAt`),
    INDEX `gratitude_comments_parentId_createdAt_idx`(`parentId`, `createdAt`),
    INDEX `gratitude_comments_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gratitude_hearts` (
    `id` VARCHAR(191) NOT NULL,
    `entryId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `gratitude_hearts_userId_idx`(`userId`),
    UNIQUE INDEX `gratitude_hearts_entryId_userId_key`(`entryId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `conversations` (
    `id` VARCHAR(191) NOT NULL,
    `userAId` VARCHAR(191) NOT NULL,
    `userBId` VARCHAR(191) NOT NULL,
    `lastMessageAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastMessageText` TEXT NULL,
    `lastSenderId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `conversations_userAId_idx`(`userAId`),
    INDEX `conversations_userBId_idx`(`userBId`),
    UNIQUE INDEX `conversations_userAId_userBId_key`(`userAId`, `userBId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `conversation_participants` (
    `id` VARCHAR(191) NOT NULL,
    `conversationId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `isAccepted` BOOLEAN NOT NULL DEFAULT true,
    `lastReadAt` DATETIME(3) NULL,
    `typingAt` DATETIME(3) NULL,
    `archivedAt` DATETIME(3) NULL,
    `mutedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `conversation_participants_userId_isAccepted_idx`(`userId`, `isAccepted`),
    UNIQUE INDEX `conversation_participants_conversationId_userId_key`(`conversationId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `direct_messages` (
    `id` VARCHAR(191) NOT NULL,
    `conversationId` VARCHAR(191) NOT NULL,
    `senderId` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `imageUrl` VARCHAR(191) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `direct_messages_conversationId_createdAt_idx`(`conversationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banned_words` (
    `id` VARCHAR(191) NOT NULL,
    `word` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `banned_words_word_key`(`word`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `page_banners` (
    `id` VARCHAR(191) NOT NULL,
    `pageKey` VARCHAR(60) NOT NULL,
    `imageUrl` VARCHAR(500) NULL,
    `imageAlt` VARCHAR(200) NULL,
    `headline` VARCHAR(120) NULL,
    `intro` TEXT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `page_banners_pageKey_key`(`pageKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `emoji` VARCHAR(8) NULL,
    `color` VARCHAR(9) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `article_categories_slug_key`(`slug`),
    INDEX `article_categories_sortOrder_idx`(`sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `articles` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `excerpt` VARCHAR(400) NULL,
    `body` TEXT NOT NULL,
    `coverUrl` VARCHAR(191) NULL,
    `coverAlt` VARCHAR(191) NULL,
    `photos` JSON NULL,
    `videoUrl` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `featuredAt` DATETIME(3) NULL,
    `publishedAt` DATETIME(3) NULL,
    `readMinutes` INTEGER NOT NULL DEFAULT 1,
    `authorAdminId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `viewCount` INTEGER NOT NULL DEFAULT 0,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `saveCount` INTEGER NOT NULL DEFAULT 0,
    `commentCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `articles_slug_key`(`slug`),
    INDEX `articles_status_publishedAt_idx`(`status`, `publishedAt`),
    INDEX `articles_categoryId_status_publishedAt_idx`(`categoryId`, `status`, `publishedAt`),
    INDEX `articles_isFeatured_featuredAt_idx`(`isFeatured`, `featuredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_comments` (
    `id` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PUBLISHED', 'REMOVED') NOT NULL DEFAULT 'PUBLISHED',
    `removedReason` TEXT NULL,
    `parentId` VARCHAR(191) NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `article_comments_articleId_status_createdAt_idx`(`articleId`, `status`, `createdAt`),
    INDEX `article_comments_parentId_createdAt_idx`(`parentId`, `createdAt`),
    INDEX `article_comments_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_comment_likes` (
    `commentId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `article_comment_likes_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`commentId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_likes` (
    `articleId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `article_likes_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`articleId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `article_saves` (
    `articleId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `article_saves_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`articleId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `events` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(400) NULL,
    `description` TEXT NOT NULL,
    `coverUrl` VARCHAR(191) NULL,
    `photos` JSON NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NULL,
    `timezone` VARCHAR(191) NOT NULL DEFAULT 'UTC',
    `isOnline` BOOLEAN NOT NULL DEFAULT false,
    `joinUrl` VARCHAR(191) NULL,
    `venueName` VARCHAR(191) NULL,
    `addressLine` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `countryId` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NULL,
    `capacity` INTEGER NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedBy` VARCHAR(191) NULL,
    `hostUserId` VARCHAR(191) NULL,
    `hostNameSnapshot` VARCHAR(191) NOT NULL,
    `hostAvatarSnapshot` VARCHAR(191) NULL,
    `createdByAdminId` VARCHAR(191) NULL,
    `chatRoomId` VARCHAR(191) NULL,
    `rsvpCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `events_slug_key`(`slug`),
    INDEX `events_status_startsAt_idx`(`status`, `startsAt`),
    INDEX `events_countryId_status_startsAt_idx`(`countryId`, `status`, `startsAt`),
    INDEX `events_hostUserId_idx`(`hostUserId`),
    INDEX `events_categoryId_status_startsAt_idx`(`categoryId`, `status`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `event_rsvps` (
    `eventId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `nameSnapshot` VARCHAR(191) NOT NULL,
    `avatarSnapshot` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `event_rsvps_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`eventId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `video_assets` (
    `id` VARCHAR(191) NOT NULL,
    `status` ENUM('UPLOADING', 'QUEUED', 'PROCESSING', 'READY', 'FAILED') NOT NULL DEFAULT 'UPLOADING',
    `ownerId` VARCHAR(191) NULL,
    `ownerKind` VARCHAR(191) NOT NULL DEFAULT 'USER',
    `category` VARCHAR(191) NOT NULL DEFAULT 'clips',
    `originalName` VARCHAR(300) NOT NULL,
    `originalMime` VARCHAR(120) NULL,
    `originalSize` INTEGER UNSIGNED NULL,
    `url` VARCHAR(500) NULL,
    `posterUrl` VARCHAR(500) NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `durationSec` DOUBLE NULL,
    `outputSize` INTEGER UNSIGNED NULL,
    `percent` INTEGER NOT NULL DEFAULT 0,
    `etaSeconds` INTEGER NULL,
    `stage` VARCHAR(60) NOT NULL DEFAULT '',
    `heartbeatAt` DATETIME(3) NULL,
    `error` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `video_assets_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `video_assets_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `library_themes` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `tagline` VARCHAR(240) NULL,
    `about` TEXT NULL,
    `coverUrl` VARCHAR(191) NULL,
    `emoji` VARCHAR(8) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `followerCount` INTEGER NOT NULL DEFAULT 0,
    `clipCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `library_themes_slug_key`(`slug`),
    INDEX `library_themes_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `theme_follows` (
    `themeId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `theme_follows_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`themeId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clips` (
    `id` VARCHAR(191) NOT NULL,
    `themeId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `caption` TEXT NULL,
    `kind` ENUM('EMBED', 'UPLOAD') NOT NULL DEFAULT 'EMBED',
    `embedUrl` VARCHAR(500) NULL,
    `videoAssetId` VARCHAR(191) NULL,
    `videoUrl` VARCHAR(500) NULL,
    `posterUrl` VARCHAR(500) NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `durationSec` DOUBLE NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT true,
    `publishedAt` DATETIME(3) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `saveCount` INTEGER NOT NULL DEFAULT 0,
    `viewCount` INTEGER NOT NULL DEFAULT 0,
    `commentCount` INTEGER NOT NULL DEFAULT 0,
    `addedByAdminId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `clips_themeId_isPublished_sortOrder_idx`(`themeId`, `isPublished`, `sortOrder`),
    INDEX `clips_isPublished_publishedAt_idx`(`isPublished`, `publishedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clip_comments` (
    `id` VARCHAR(191) NOT NULL,
    `clipId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorNameSnapshot` VARCHAR(191) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` TEXT NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PUBLISHED', 'REMOVED') NOT NULL DEFAULT 'PUBLISHED',
    `removedReason` TEXT NULL,
    `parentId` VARCHAR(191) NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `clip_comments_clipId_status_createdAt_idx`(`clipId`, `status`, `createdAt`),
    INDEX `clip_comments_parentId_createdAt_idx`(`parentId`, `createdAt`),
    INDEX `clip_comments_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clip_comment_likes` (
    `commentId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `clip_comment_likes_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`commentId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `post_comment_reactions` (
    `commentId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `post_comment_reactions_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`commentId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `confession_comment_reactions` (
    `commentId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `confession_comment_reactions_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`commentId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gratitude_comment_reactions` (
    `commentId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `gratitude_comment_reactions_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`commentId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clip_likes` (
    `clipId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('LIKE', 'HEART', 'CARE', 'STRENGTH', 'PROUD', 'SAME') NOT NULL DEFAULT 'LIKE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `clip_likes_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`clipId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clip_saves` (
    `clipId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `clip_saves_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`clipId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `uploaded_files` (
    `id` VARCHAR(191) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `relPath` VARCHAR(500) NOT NULL,
    `category` VARCHAR(40) NOT NULL,
    `bytes` INTEGER UNSIGNED NOT NULL,
    `mime` VARCHAR(120) NULL,
    `ownerId` VARCHAR(191) NULL,
    `ownerKind` VARCHAR(10) NOT NULL DEFAULT 'USER',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uploaded_files_url_key`(`url`),
    INDEX `uploaded_files_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `uploaded_files_category_createdAt_idx`(`category`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaigns` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(400) NULL,
    `body` TEXT NULL,
    `coverUrl` VARCHAR(191) NULL,
    `photos` JSON NULL,
    `emoji` VARCHAR(8) NULL,
    `callToAction` VARCHAR(120) NULL,
    `ctaUrl` VARCHAR(500) NULL,
    `status` ENUM('PENDING', 'DRAFT', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `publishedAt` DATETIME(3) NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `countryId` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NULL,
    `submittedByUserId` VARCHAR(191) NULL,
    `submitterNameSnapshot` VARCHAR(120) NULL,
    `submitterAvatarSnapshot` VARCHAR(191) NULL,
    `reviewNote` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedByAdminId` VARCHAR(191) NULL,
    `chatRoomId` VARCHAR(191) NULL,
    `petitionId` VARCHAR(191) NULL,
    `supporterCount` INTEGER NOT NULL DEFAULT 0,
    `createdByAdminId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `campaigns_slug_key`(`slug`),
    INDEX `campaigns_status_publishedAt_idx`(`status`, `publishedAt`),
    INDEX `campaigns_countryId_status_idx`(`countryId`, `status`),
    INDEX `campaigns_categoryId_status_publishedAt_idx`(`categoryId`, `status`, `publishedAt`),
    INDEX `campaigns_submittedByUserId_idx`(`submittedByUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_articles` (
    `campaignId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `campaign_articles_articleId_idx`(`articleId`),
    PRIMARY KEY (`campaignId`, `articleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_events` (
    `campaignId` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `campaign_events_eventId_idx`(`eventId`),
    PRIMARY KEY (`campaignId`, `eventId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_supports` (
    `campaignId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `campaign_supports_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`campaignId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `places` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `type` ENUM('RECOVERY_PROGRAM', 'CLINIC', 'COUNSELLING', 'CHURCH', 'FOOD_BANK', 'ANIMAL_SHELTER', 'SHELTER', 'COMMUNITY_CENTRE', 'DONATING_BUSINESS', 'OTHER') NOT NULL DEFAULT 'OTHER',
    `summary` VARCHAR(400) NULL,
    `about` TEXT NULL,
    `addressLine` VARCHAR(300) NULL,
    `city` VARCHAR(120) NULL,
    `postcode` VARCHAR(30) NULL,
    `countryId` VARCHAR(191) NULL,
    `stateId` VARCHAR(191) NULL,
    `latitude` DOUBLE NULL,
    `longitude` DOUBLE NULL,
    `geocodedAt` DATETIME(3) NULL,
    `geocodeError` VARCHAR(300) NULL,
    `phone` VARCHAR(40) NULL,
    `email` VARCHAR(200) NULL,
    `website` VARCHAR(500) NULL,
    `hours` JSON NULL,
    `needs` TEXT NULL,
    `coverUrl` VARCHAR(191) NULL,
    `photos` JSON NULL,
    `isDonor` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CLOSED') NOT NULL DEFAULT 'PENDING',
    `reviewNote` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedByAdminId` VARCHAR(191) NULL,
    `submittedByUserId` VARCHAR(191) NULL,
    `submitterSnapshot` VARCHAR(120) NULL,
    `chatRoomId` VARCHAR(191) NULL,
    `saveCount` INTEGER NOT NULL DEFAULT 0,
    `viewCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `places_slug_key`(`slug`),
    INDEX `places_status_type_idx`(`status`, `type`),
    INDEX `places_countryId_status_idx`(`countryId`, `status`),
    INDEX `places_status_latitude_longitude_idx`(`status`, `latitude`, `longitude`),
    INDEX `places_submittedByUserId_idx`(`submittedByUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `place_reports` (
    `id` VARCHAR(191) NOT NULL,
    `placeId` VARCHAR(191) NOT NULL,
    `kind` ENUM('CLOSED_DOWN', 'MOVED', 'WRONG_DETAILS', 'DUPLICATE', 'NOT_APPROPRIATE', 'OTHER') NOT NULL,
    `notes` TEXT NULL,
    `reporterId` VARCHAR(191) NULL,
    `reporterSnapshot` VARCHAR(120) NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `resolvedByAdminId` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolution` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `place_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `place_reports_placeId_createdAt_idx`(`placeId`, `createdAt`),
    INDEX `place_reports_reporterId_idx`(`reporterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `place_saves` (
    `placeId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `place_saves_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`placeId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `place_filter_sets` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `filters` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `place_filter_sets_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `event_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `emoji` VARCHAR(8) NULL,
    `color` VARCHAR(9) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `event_categories_slug_key`(`slug`),
    INDEX `event_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `live_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `emoji` VARCHAR(8) NULL,
    `color` VARCHAR(9) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `live_categories_slug_key`(`slug`),
    INDEX `live_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `live_streams` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(40) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(400) NULL,
    `status` ENUM('IDLE', 'LIVE', 'ENDED') NOT NULL DEFAULT 'IDLE',
    `visibility` ENUM('PUBLIC', 'UNLISTED') NOT NULL DEFAULT 'PUBLIC',
    `ownerUserId` VARCHAR(191) NULL,
    `ownerNameSnapshot` VARCHAR(120) NOT NULL,
    `ownerAvatarSnapshot` VARCHAR(191) NULL,
    `countryId` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NULL,
    `startedAt` DATETIME(3) NULL,
    `endedAt` DATETIME(3) NULL,
    `endedBy` VARCHAR(24) NULL,
    `endReason` TEXT NULL,
    `maxDurationMin` INTEGER NOT NULL DEFAULT 120,
    `viewerCount` INTEGER NOT NULL DEFAULT 0,
    `viewerPeak` INTEGER NOT NULL DEFAULT 0,
    `viewCount` INTEGER NOT NULL DEFAULT 0,
    `recordingEnabled` BOOLEAN NOT NULL DEFAULT false,
    `recordingStartedAt` DATETIME(3) NULL,
    `recordingStoppedAt` DATETIME(3) NULL,
    `recordingDeletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `live_streams_slug_key`(`slug`),
    INDEX `live_streams_status_startedAt_idx`(`status`, `startedAt`),
    INDEX `live_streams_visibility_status_startedAt_idx`(`visibility`, `status`, `startedAt`),
    INDEX `live_streams_ownerUserId_createdAt_idx`(`ownerUserId`, `createdAt`),
    INDEX `live_streams_countryId_status_idx`(`countryId`, `status`),
    INDEX `live_streams_categoryId_status_startedAt_idx`(`categoryId`, `status`, `startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `live_comments` (
    `id` VARCHAR(191) NOT NULL,
    `streamId` VARCHAR(191) NOT NULL,
    `authorUserId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(120) NOT NULL,
    `authorAvatarSnapshot` VARCHAR(191) NULL,
    `body` VARCHAR(500) NOT NULL,
    `removedAt` DATETIME(3) NULL,
    `removedBy` VARCHAR(24) NULL,
    `removedReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `live_comments_streamId_createdAt_idx`(`streamId`, `createdAt`),
    INDEX `live_comments_authorUserId_createdAt_idx`(`authorUserId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `live_stream_grants` (
    `token` VARCHAR(64) NOT NULL,
    `streamId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `lastUsedAt` DATETIME(3) NULL,
    `useCount` INTEGER NOT NULL DEFAULT 0,
    `lastIp` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `live_stream_grants_streamId_idx`(`streamId`),
    INDEX `live_stream_grants_expiresAt_idx`(`expiresAt`),
    UNIQUE INDEX `live_stream_grants_streamId_userId_key`(`streamId`, `userId`),
    PRIMARY KEY (`token`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donations` (
    `id` VARCHAR(191) NOT NULL,
    `stripeSessionId` VARCHAR(255) NULL,
    `stripePaymentIntentId` VARCHAR(255) NULL,
    `stripeChargeId` VARCHAR(255) NULL,
    `grossCents` INTEGER NOT NULL,
    `stripeFeeCents` INTEGER NOT NULL DEFAULT 0,
    `platformFeeCents` INTEGER NOT NULL DEFAULT 0,
    `netCents` INTEGER NOT NULL,
    `refundedCents` INTEGER NOT NULL DEFAULT 0,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'usd',
    `donorUserId` VARCHAR(191) NULL,
    `donorNameSnapshot` VARCHAR(120) NULL,
    `donorEmail` VARCHAR(320) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `message` VARCHAR(500) NULL,
    `recipientUserId` VARCHAR(191) NULL,
    `recipientNameSnapshot` VARCHAR(120) NULL,
    `campaignId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `causeTitleSnapshot` VARCHAR(200) NULL,
    `status` ENUM('PENDING', 'SUCCEEDED', 'REFUNDED', 'FAILED', 'DISPUTED') NOT NULL DEFAULT 'PENDING',
    `availableAt` DATETIME(3) NULL,
    `succeededAt` DATETIME(3) NULL,
    `refundedAt` DATETIME(3) NULL,
    `failedAt` DATETIME(3) NULL,
    `feeUnknown` BOOLEAN NOT NULL DEFAULT false,
    `disputedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `donations_stripeSessionId_key`(`stripeSessionId`),
    UNIQUE INDEX `donations_stripePaymentIntentId_key`(`stripePaymentIntentId`),
    INDEX `donations_recipientUserId_status_availableAt_idx`(`recipientUserId`, `status`, `availableAt`),
    INDEX `donations_donorUserId_createdAt_idx`(`donorUserId`, `createdAt`),
    INDEX `donations_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `donations_stripeChargeId_idx`(`stripeChargeId`),
    INDEX `donations_campaignId_status_idx`(`campaignId`, `status`),
    INDEX `donations_eventId_status_idx`(`eventId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payout_methods` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('PAYPAL', 'BANK', 'WISE', 'CHECK') NOT NULL,
    `label` VARCHAR(80) NULL,
    `details` TEXT NOT NULL,
    `displayHint` VARCHAR(120) NOT NULL,
    `isDefault` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `payout_methods_userId_isDefault_idx`(`userId`, `isDefault`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payouts` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `userNameSnapshot` VARCHAR(120) NOT NULL,
    `userEmailSnapshot` VARCHAR(320) NULL,
    `amountCents` INTEGER NOT NULL,
    `feeBasisPoints` INTEGER NOT NULL,
    `feeCents` INTEGER NOT NULL,
    `netCents` INTEGER NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'usd',
    `methodId` VARCHAR(191) NULL,
    `methodSnapshot` JSON NOT NULL,
    `status` ENUM('REQUESTED', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `reviewedByAdminId` VARCHAR(191) NULL,
    `adminNote` TEXT NULL,
    `rejectionReason` TEXT NULL,
    `externalRef` VARCHAR(160) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `payouts_userId_status_idx`(`userId`, `status`),
    INDEX `payouts_status_requestedAt_idx`(`status`, `requestedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `town_hero_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `emoji` VARCHAR(8) NULL,
    `color` VARCHAR(9) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `town_hero_categories_slug_key`(`slug`),
    INDEX `town_hero_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `town_heroes` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `heroName` VARCHAR(120) NOT NULL,
    `town` VARCHAR(120) NULL,
    `countryId` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `photoUrl` VARCHAR(191) NULL,
    `photoAlt` VARCHAR(300) NULL,
    `summary` VARCHAR(400) NULL,
    `body` TEXT NOT NULL,
    `nominatedByUserId` VARCHAR(191) NULL,
    `nominatorSnapshot` VARCHAR(120) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedByAdminId` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `featuredAt` DATETIME(3) NULL,
    `heartCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `town_heroes_slug_key`(`slug`),
    INDEX `town_heroes_status_approvedAt_idx`(`status`, `approvedAt`),
    INDEX `town_heroes_countryId_status_approvedAt_idx`(`countryId`, `status`, `approvedAt`),
    INDEX `town_heroes_categoryId_status_approvedAt_idx`(`categoryId`, `status`, `approvedAt`),
    INDEX `town_heroes_nominatedByUserId_idx`(`nominatedByUserId`),
    INDEX `town_heroes_isFeatured_featuredAt_idx`(`isFeatured`, `featuredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `town_hero_hearts` (
    `heroId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `town_hero_hearts_userId_idx`(`userId`),
    PRIMARY KEY (`heroId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `verification_tokens` ADD CONSTRAINT `verification_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_activities` ADD CONSTRAINT `user_activities_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `admin_action_logs` ADD CONSTRAINT `admin_action_logs_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admin_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `admin_action_logs` ADD CONSTRAINT `admin_action_logs_targetUserId_fkey` FOREIGN KEY (`targetUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `admin_notifications` ADD CONSTRAINT `admin_notifications_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admin_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `posts` ADD CONSTRAINT `posts_countryId_fkey` FOREIGN KEY (`countryId`) REFERENCES `countries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `posts` ADD CONSTRAINT `posts_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_comments` ADD CONSTRAINT `post_comments_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_comments` ADD CONSTRAINT `post_comments_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_likes` ADD CONSTRAINT `post_likes_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_likes` ADD CONSTRAINT `post_likes_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_saves` ADD CONSTRAINT `post_saves_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_saves` ADD CONSTRAINT `post_saves_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_reports` ADD CONSTRAINT `post_reports_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_reports` ADD CONSTRAINT `post_reports_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_reports` ADD CONSTRAINT `post_reports_resolvedById_fkey` FOREIGN KEY (`resolvedById`) REFERENCES `admin_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_regions` ADD CONSTRAINT `sub_regions_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `countries` ADD CONSTRAINT `countries_subRegionId_fkey` FOREIGN KEY (`subRegionId`) REFERENCES `sub_regions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `states` ADD CONSTRAINT `states_countryId_fkey` FOREIGN KEY (`countryId`) REFERENCES `countries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `translations` ADD CONSTRAINT `translations_stringId_fkey` FOREIGN KEY (`stringId`) REFERENCES `translation_strings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `translations` ADD CONSTRAINT `translations_localeCode_fkey` FOREIGN KEY (`localeCode`) REFERENCES `locales`(`code`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_reflections` ADD CONSTRAINT `daily_reflections_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_reflections` ADD CONSTRAINT `daily_reflections_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `daily_questions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_streaks` ADD CONSTRAINT `user_streaks_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_badges` ADD CONSTRAINT `user_badges_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `petitions` ADD CONSTRAINT `petitions_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `petition_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `petition_signatures` ADD CONSTRAINT `petition_signatures_petitionId_fkey` FOREIGN KEY (`petitionId`) REFERENCES `petitions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `petition_reactions` ADD CONSTRAINT `petition_reactions_petitionId_fkey` FOREIGN KEY (`petitionId`) REFERENCES `petitions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_rooms` ADD CONSTRAINT `chat_rooms_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `chat_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_memberships` ADD CONSTRAINT `chat_memberships_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `chat_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `chat_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_replyToId_fkey` FOREIGN KEY (`replyToId`) REFERENCES `chat_messages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_message_reactions` ADD CONSTRAINT `chat_message_reactions_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `chat_messages`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_message_reports` ADD CONSTRAINT `chat_message_reports_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `chat_messages`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `confessions` ADD CONSTRAINT `confessions_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `confession_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `confession_supports` ADD CONSTRAINT `confession_supports_confessionId_fkey` FOREIGN KEY (`confessionId`) REFERENCES `confessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `confession_comments` ADD CONSTRAINT `confession_comments_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `confession_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `confession_comments` ADD CONSTRAINT `confession_comments_confessionId_fkey` FOREIGN KEY (`confessionId`) REFERENCES `confessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gratitude_entries` ADD CONSTRAINT `gratitude_entries_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `gratitude_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gratitude_comments` ADD CONSTRAINT `gratitude_comments_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `gratitude_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gratitude_comments` ADD CONSTRAINT `gratitude_comments_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `gratitude_entries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gratitude_hearts` ADD CONSTRAINT `gratitude_hearts_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `gratitude_entries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversation_participants` ADD CONSTRAINT `conversation_participants_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `direct_messages` ADD CONSTRAINT `direct_messages_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `articles` ADD CONSTRAINT `articles_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `article_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_comments` ADD CONSTRAINT `article_comments_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `article_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_comments` ADD CONSTRAINT `article_comments_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_comment_likes` ADD CONSTRAINT `article_comment_likes_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `article_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_likes` ADD CONSTRAINT `article_likes_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `article_saves` ADD CONSTRAINT `article_saves_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `events` ADD CONSTRAINT `events_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `event_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event_rsvps` ADD CONSTRAINT `event_rsvps_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `theme_follows` ADD CONSTRAINT `theme_follows_themeId_fkey` FOREIGN KEY (`themeId`) REFERENCES `library_themes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clips` ADD CONSTRAINT `clips_themeId_fkey` FOREIGN KEY (`themeId`) REFERENCES `library_themes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clip_comments` ADD CONSTRAINT `clip_comments_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `clip_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clip_comments` ADD CONSTRAINT `clip_comments_clipId_fkey` FOREIGN KEY (`clipId`) REFERENCES `clips`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clip_comment_likes` ADD CONSTRAINT `clip_comment_likes_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `clip_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `post_comment_reactions` ADD CONSTRAINT `post_comment_reactions_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `post_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `confession_comment_reactions` ADD CONSTRAINT `confession_comment_reactions_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `confession_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gratitude_comment_reactions` ADD CONSTRAINT `gratitude_comment_reactions_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `gratitude_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clip_likes` ADD CONSTRAINT `clip_likes_clipId_fkey` FOREIGN KEY (`clipId`) REFERENCES `clips`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clip_saves` ADD CONSTRAINT `clip_saves_clipId_fkey` FOREIGN KEY (`clipId`) REFERENCES `clips`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaigns` ADD CONSTRAINT `campaigns_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `campaign_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_articles` ADD CONSTRAINT `campaign_articles_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_articles` ADD CONSTRAINT `campaign_articles_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_events` ADD CONSTRAINT `campaign_events_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_events` ADD CONSTRAINT `campaign_events_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_supports` ADD CONSTRAINT `campaign_supports_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `place_reports` ADD CONSTRAINT `place_reports_placeId_fkey` FOREIGN KEY (`placeId`) REFERENCES `places`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `place_saves` ADD CONSTRAINT `place_saves_placeId_fkey` FOREIGN KEY (`placeId`) REFERENCES `places`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `live_streams` ADD CONSTRAINT `live_streams_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `live_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `live_comments` ADD CONSTRAINT `live_comments_streamId_fkey` FOREIGN KEY (`streamId`) REFERENCES `live_streams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `live_stream_grants` ADD CONSTRAINT `live_stream_grants_streamId_fkey` FOREIGN KEY (`streamId`) REFERENCES `live_streams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_methods` ADD CONSTRAINT `payout_methods_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payouts` ADD CONSTRAINT `payouts_methodId_fkey` FOREIGN KEY (`methodId`) REFERENCES `payout_methods`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `town_heroes` ADD CONSTRAINT `town_heroes_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `town_hero_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `town_hero_hearts` ADD CONSTRAINT `town_hero_hearts_heroId_fkey` FOREIGN KEY (`heroId`) REFERENCES `town_heroes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

