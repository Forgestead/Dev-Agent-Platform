ALTER TABLE `issue_session` ADD `merge_gate` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merge_attempt_kind` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `pr_opened_at` integer;--> statement-breakpoint
ALTER TABLE `pr_review` ADD `denials` integer DEFAULT 0 NOT NULL;