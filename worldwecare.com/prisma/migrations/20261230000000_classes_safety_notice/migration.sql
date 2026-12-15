-- The Classes category's safety notice is shown to the teacher (when
-- setting up a broadcast) AND to everyone watching. The first wording
-- spoke to the teacher only ("You are teaching on World We Care…"), so
-- parents and students read an instruction meant for someone else.
-- Only changed while it is still the original text: an admin's own
-- wording is left alone.
UPDATE `live_categories`
SET `safetyNotice` = 'Classes are for learning. Keep to the lesson and never ask for or share personal details. Outside the class, teachers talk to parents, not children.',
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `slug` = 'classes'
  AND `safetyNotice` = 'You are teaching on World We Care. If children are watching, keep to the lesson, never ask for personal details, and talk to parents, not children, outside the class.';
