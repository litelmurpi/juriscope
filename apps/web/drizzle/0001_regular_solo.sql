CREATE TYPE "public"."chat_message_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."collection_kind" AS ENUM('regulation', 'document', 'comparison', 'saved_result');--> statement-breakpoint
CREATE TYPE "public"."comment_stance" AS ENUM('support', 'oppose', 'suggestion');--> statement-breakpoint
CREATE TYPE "public"."comment_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."comparison_source" AS ENUM('paste', 'pdf', 'regulation');--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"role" "chat_message_role" NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"context" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_sessions_owner_id_unique" UNIQUE("owner_id","id")
);
--> statement-breakpoint
CREATE TABLE "collection_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" "collection_kind" NOT NULL,
	"comparison_id" uuid,
	"upload_id" uuid,
	"frbr" text,
	"title" text NOT NULL,
	"subtitle" text,
	"href" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_items_owner_comparison_unique" UNIQUE("owner_id","kind","comparison_id"),
	CONSTRAINT "collection_items_owner_upload_unique" UNIQUE("owner_id","upload_id"),
	CONSTRAINT "collection_items_owner_frbr_unique" UNIQUE("owner_id","frbr"),
	CONSTRAINT "collection_items_target_check" CHECK (
    ("collection_items"."kind" = 'regulation' and "collection_items"."frbr" is not null and "collection_items"."comparison_id" is null and "collection_items"."upload_id" is null)
    or ("collection_items"."kind" = 'document' and "collection_items"."upload_id" is not null and "collection_items"."comparison_id" is null and "collection_items"."frbr" is null)
    or ("collection_items"."kind" in ('comparison', 'saved_result') and "collection_items"."comparison_id" is not null and "collection_items"."upload_id" is null and "collection_items"."frbr" is null)
  )
);
--> statement-breakpoint
CREATE TABLE "comment_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comment_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comment_votes_comment_user_unique" UNIQUE("comment_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"article_id" text NOT NULL,
	"href" text NOT NULL,
	"author_name" text NOT NULL,
	"stance" "comment_stance" NOT NULL,
	"body" text NOT NULL,
	"proposed_text" text,
	"upvotes" integer DEFAULT 0 NOT NULL,
	"status" "comment_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "comments_published_at_check" CHECK (("comments"."status" = 'published') = ("comments"."published_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "comparisons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"source" "comparison_source" NOT NULL,
	"old_label" text NOT NULL,
	"new_label" text NOT NULL,
	"old_text" text NOT NULL,
	"new_text" text NOT NULL,
	"regulation_ref" text,
	"stats" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comparisons_owner_id_unique" UNIQUE("owner_id","id"),
	CONSTRAINT "comparisons_regulation_ref_check" CHECK (("comparisons"."source" = 'regulation') = ("comparisons"."regulation_ref" is not null))
);
--> statement-breakpoint
CREATE TABLE "uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"filename" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"extracted_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uploads_owner_id_unique" UNIQUE("owner_id","id")
);
--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_owner_session_fk" FOREIGN KEY ("owner_id","session_id") REFERENCES "public"."chat_sessions"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_items" ADD CONSTRAINT "collection_items_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_items" ADD CONSTRAINT "collection_items_owner_comparison_fk" FOREIGN KEY ("owner_id","comparison_id") REFERENCES "public"."comparisons"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_items" ADD CONSTRAINT "collection_items_owner_upload_fk" FOREIGN KEY ("owner_id","upload_id") REFERENCES "public"."uploads"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_votes" ADD CONSTRAINT "comment_votes_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_votes" ADD CONSTRAINT "comment_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparisons" ADD CONSTRAINT "comparisons_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_messages_owner_session_created_idx" ON "chat_messages" USING btree ("owner_id","session_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_sessions_owner_updated_idx" ON "chat_sessions" USING btree ("owner_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "collection_items_owner_created_idx" ON "collection_items" USING btree ("owner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "comment_votes_user_id_idx" ON "comment_votes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "comments_owner_updated_idx" ON "comments" USING btree ("owner_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "comments_article_status_idx" ON "comments" USING btree ("article_id","status");--> statement-breakpoint
CREATE INDEX "comparisons_owner_updated_idx" ON "comparisons" USING btree ("owner_id","updated_at" DESC NULLS LAST);