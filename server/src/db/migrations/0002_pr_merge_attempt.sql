ALTER TABLE `issue_session` ADD `merge_attempt_sha` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merge_attempt_at` integer;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merge_wait_since` integer;