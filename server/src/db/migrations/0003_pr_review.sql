CREATE TABLE `pr_review` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`round` integer NOT NULL,
	`head_sha` text NOT NULL,
	`base_sha` text NOT NULL,
	`patch_id` text,
	`engine` text NOT NULL,
	`level` text NOT NULL,
	`ran_ok` integer DEFAULT false NOT NULL,
	`why` text,
	`raw` text,
	`findings` text DEFAULT '[]' NOT NULL,
	`verdict` text NOT NULL,
	`rebuttal` text,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_pr_review_session` ON `pr_review` (`session_id`,`id`);--> statement-breakpoint
ALTER TABLE `issue_session` ADD `review_fix_rounds` integer DEFAULT 0 NOT NULL;