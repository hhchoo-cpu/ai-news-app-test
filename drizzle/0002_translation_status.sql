ALTER TABLE "articles" ADD COLUMN "translation_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "translation_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "translation_error" text;--> statement-breakpoint
CREATE INDEX "articles_translation_pending_idx" ON "articles" USING btree ("translation_status","published_at" DESC NULLS LAST) WHERE "articles"."translation_status" <> 'done';--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_translation_status_valid" CHECK ("articles"."translation_status" in ('pending', 'done', 'failed'));--> statement-breakpoint
-- 기존에 이미 번역된 기사(title_ko 있음)는 done으로 보정한다. 안 하면 전부 pending이 되어 Claude가 다시 호출된다.
UPDATE "articles" SET "translation_status" = 'done' WHERE "title_ko" IS NOT NULL;
