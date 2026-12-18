CREATE TABLE "official_diff_cache" (
	"cache_key" text PRIMARY KEY NOT NULL,
	"before_frbr" text NOT NULL,
	"after_frbr" text NOT NULL,
	"parser_version" text NOT NULL,
	"diff_version" text NOT NULL,
	"bytes_compressed" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "official_metadata_cache" (
	"frbr" text PRIMARY KEY NOT NULL,
	"work_json" jsonb NOT NULL,
	"source_url" text,
	"source_candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pairing_json" jsonb,
	"pairing_cached_at" timestamp with time zone,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "official_diff_eviction_idx" ON "official_diff_cache" USING btree ("last_read_at","cache_key");--> statement-breakpoint
CREATE INDEX "official_diff_pair_idx" ON "official_diff_cache" USING btree ("before_frbr","after_frbr");--> statement-breakpoint
CREATE INDEX "official_metadata_expires_idx" ON "official_metadata_cache" USING btree ("expires_at");