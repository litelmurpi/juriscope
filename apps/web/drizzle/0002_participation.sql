ALTER TABLE "comments" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "comments_owner_created_idx" ON "comments" USING btree ("owner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_deleted_draft_check" CHECK ("comments"."deleted_at" is null or ("comments"."status" = 'draft' and "comments"."body" = '' and "comments"."proposed_text" is null and "comments"."author_name" = ''));--> statement-breakpoint
CREATE FUNCTION create_comment_draft(
  author_id uuid, target text, target_href text, display_name text,
  draft_stance comment_stance, draft_body text, proposal text
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  recent_count integer;
  draft_id uuid;
  checked_at timestamptz;
BEGIN
  -- Serialize check and insert for the same author, including over Neon HTTP.
  PERFORM pg_advisory_xact_lock(hashtextextended(author_id::text, 0));
  checked_at := clock_timestamp();
  SELECT count(*) INTO recent_count FROM comments
    WHERE owner_id = author_id AND created_at > checked_at - interval '10 minutes';
  IF recent_count >= 5 THEN
    RETURN NULL;
  END IF;
  INSERT INTO comments (owner_id, article_id, href, author_name, stance, body, proposed_text, created_at, updated_at)
    VALUES (author_id, target, target_href, display_name, draft_stance, draft_body, proposal, checked_at, checked_at)
    RETURNING id INTO draft_id;
  RETURN draft_id;
END;
$$;--> statement-breakpoint
UPDATE comments SET upvotes = (SELECT count(*) FROM comment_votes WHERE comment_id = comments.id);--> statement-breakpoint
CREATE FUNCTION update_comment_vote_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE comments SET upvotes = upvotes + 1 WHERE id = NEW.comment_id;
  ELSE
    UPDATE comments SET upvotes = upvotes - 1 WHERE id = OLD.comment_id;
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER comment_votes_count_change
  AFTER INSERT OR DELETE ON comment_votes
  FOR EACH ROW EXECUTE FUNCTION update_comment_vote_count();--> statement-breakpoint
CREATE FUNCTION toggle_comment_vote(target_id uuid, voter_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  voted boolean;
  total integer;
BEGIN
  PERFORM id FROM comments WHERE id = target_id AND status = 'published' FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  DELETE FROM comment_votes WHERE comment_id = target_id AND user_id = voter_id;
  voted := NOT FOUND;
  IF voted THEN
    INSERT INTO comment_votes (comment_id, user_id) VALUES (target_id, voter_id);
  END IF;
  SELECT upvotes INTO total FROM comments WHERE id = target_id;
  RETURN jsonb_build_object('voted', voted, 'upvotes', total);
END;
$$;
