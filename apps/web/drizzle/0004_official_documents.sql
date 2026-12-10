CREATE TABLE "official_documents" (
	"frbr" text PRIMARY KEY NOT NULL,
	"parser_version" text NOT NULL,
	"method" text NOT NULL,
	"page_count" integer NOT NULL,
	"bytes_compressed" "bytea" NOT NULL,
	"outline" jsonb NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"last_read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"extracted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "official_documents_eviction_idx" ON "official_documents" USING btree ("pinned","last_read_at","frbr");