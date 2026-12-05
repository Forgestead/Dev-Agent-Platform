CREATE TABLE `agent_skill` (
	`name` text PRIMARY KEY NOT NULL,
	`description` text NOT NULL,
	`body` text NOT NULL,
	`stages` text,
	`enabled` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bot_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `claude_usage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`source` text NOT NULL,
	`stage` text,
	`model` text,
	`ref` text,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cache_read` integer DEFAULT 0 NOT NULL,
	`cache_create` integer DEFAULT 0 NOT NULL,
	`limit_hit` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_claude_usage_at` ON `claude_usage` (`at`);--> statement-breakpoint
CREATE TABLE `issue_event` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`kind` text NOT NULL,
	`message` text,
	`detail` text,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_issue_event_session` ON `issue_event` (`session_id`,`id`);--> statement-breakpoint
CREATE TABLE `issue_session` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_path` text NOT NULL,
	`issue_number` integer NOT NULL,
	`issue_title` text,
	`issue_url` text,
	`default_branch` text,
	`state` text NOT NULL,
	`claude_session_id` text,
	`branch_name` text,
	`design_text` text,
	`change_summary` text,
	`commit_sha` text,
	`pr_url` text,
	`last_error` text,
	`feedback_rounds` integer DEFAULT 0 NOT NULL,
	`verify_rounds` integer DEFAULT 0 NOT NULL,
	`verify_result` text,
	`work_type` text,
	`base_branch` text,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_issue_session_issue` ON `issue_session` (`project_path`,`issue_number`);--> statement-breakpoint
CREATE TABLE `maintain_turn` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`thread_id` integer DEFAULT 0 NOT NULL,
	`question` text NOT NULL,
	`answer_md` text,
	`state` text NOT NULL,
	`claude_session_id` text,
	`model` text,
	`last_error` text,
	`turns` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`elapsed_ms` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_maintain_turn_thread` ON `maintain_turn` (`thread_id`,`id`);--> statement-breakpoint
CREATE TABLE `mcp_server` (
	`name` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`url` text,
	`command` text,
	`args` text,
	`headers` text,
	`tools` text,
	`description` text,
	`enabled` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notification` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`level` text NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`link` text,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `research_job` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`parent_id` integer,
	`root_id` integer DEFAULT 0 NOT NULL,
	`question` text NOT NULL,
	`projects` text NOT NULL,
	`model` text,
	`effort` text,
	`state` text NOT NULL,
	`claude_session_id` text,
	`result_md` text,
	`last_error` text,
	`turns` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`elapsed_ms` integer DEFAULT 0 NOT NULL,
	`notify` integer DEFAULT false NOT NULL,
	`requester` text,
	`verify` integer DEFAULT false NOT NULL,
	`verify_state` text,
	`verify_md` text,
	`kind` text DEFAULT 'doc' NOT NULL,
	`attachments` text,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_research_job_root` ON `research_job` (`root_id`,`id`);--> statement-breakpoint
CREATE TABLE `routine` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`question` text NOT NULL,
	`projects` text NOT NULL,
	`model` text,
	`effort` text,
	`verify` integer,
	`days` text,
	`run_at` text NOT NULL,
	`notify` integer DEFAULT false NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_run_at` integer,
	`last_job_id` integer,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workspace` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`mode` text DEFAULT 'bypass' NOT NULL,
	`ops_mcp` integer DEFAULT false NOT NULL,
	`mcp_servers` text,
	`skills` text,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workspace_turn` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`thread_id` integer DEFAULT 0 NOT NULL,
	`question` text NOT NULL,
	`answer_md` text,
	`state` text NOT NULL,
	`claude_session_id` text,
	`model` text,
	`last_error` text,
	`turns` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`elapsed_ms` integer DEFAULT 0 NOT NULL,
	`changed` text,
	`origin` text,
	`reverted_at` integer,
	`created_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`updated_at` integer DEFAULT (cast(round((julianday('now') - 2440587.5) * 86400000) as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_workspace_turn_thread` ON `workspace_turn` (`workspace_id`,`thread_id`,`id`);