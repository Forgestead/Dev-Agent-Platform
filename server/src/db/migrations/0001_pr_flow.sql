ALTER TABLE `issue_session` ADD `pr_number` integer;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `head_sha` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `pushed_shas` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `pr_automation` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `ci_state` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `ci_since` integer;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `ci_detail` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `ci_fix_rounds` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merge_manual` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `wait_reason` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merged_at` integer;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merge_sha` text;--> statement-breakpoint
ALTER TABLE `issue_session` ADD `merge_kind` text;