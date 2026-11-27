CREATE TABLE `workspace_imports` (
	`workspace` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `company_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`metadata` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `research` (
	`workspace` text NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`workspace`, `id`)
);
--> statement-breakpoint
CREATE TABLE `seed_versions` (
	`id` text PRIMARY KEY NOT NULL
);
