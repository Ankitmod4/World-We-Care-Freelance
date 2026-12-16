-- Requirements audit (payments): the reason given for a refund. Additive.

-- AlterTable
ALTER TABLE `donations` ADD COLUMN `refundReason` TEXT NULL;

