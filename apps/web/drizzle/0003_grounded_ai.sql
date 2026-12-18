CREATE TABLE "ai_analyses" (
	"article_id" text NOT NULL,
	"persona" text NOT NULL,
	"context_hash" text NOT NULL,
	"structured_explanation" jsonb NOT NULL,
	"cached_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_analyses_article_persona_unique" UNIQUE("article_id","persona")
);
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "answer" jsonb;