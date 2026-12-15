-- AlterTable
ALTER TABLE `chat_rooms` ADD COLUMN `groupId` VARCHAR(191) NULL,
    MODIFY `tier` ENUM('PUBLIC', 'SUPPORT', 'CRISIS', 'CAVALRY', 'GROUP') NOT NULL DEFAULT 'PUBLIC';

-- CreateIndex
CREATE UNIQUE INDEX `chat_rooms_groupId_key` ON `chat_rooms`(`groupId`);

