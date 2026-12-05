-- Live streams and their chat comments can be reported (same queue as other content).
ALTER TABLE `content_comment_reports` MODIFY `kind` ENUM('ARTICLE_COMMENT', 'CLIP_COMMENT', 'GRATITUDE_COMMENT', 'MEMBER', 'DIRECT_MESSAGE', 'GRATITUDE_POST', 'EVENT', 'PETITION', 'CAMPAIGN', 'TOWN_HERO', 'LIVE_STREAM', 'LIVE_COMMENT') NOT NULL;
