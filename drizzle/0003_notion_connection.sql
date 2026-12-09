CREATE TABLE "notion_connection" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"client_info_enc" text NOT NULL,
	"access_token_enc" text,
	"refresh_token_enc" text,
	"token_expires_at" timestamp with time zone,
	"pending_state" text,
	"pending_verifier_enc" text,
	"pending_started_at" timestamp with time zone,
	"database_id" text,
	"data_source_id" text,
	"database_title" text,
	"connected_by_user_id" text NOT NULL,
	"workspace_name" text,
	"connected_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notion_connection_single_row" CHECK ("notion_connection"."id" = 1)
);
