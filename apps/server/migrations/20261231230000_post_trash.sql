ALTER TABLE posts
    ADD COLUMN deleted_at timestamptz,
    ADD COLUMN deleted_by text,
    ADD CONSTRAINT posts_deleted_by_someone CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
    ADD CONSTRAINT posts_public_not_in_trash CHECK (deleted_at IS NULL OR state <> 'public');

CREATE INDEX posts_trash ON posts (blog_id, deleted_at DESC, id DESC) WHERE deleted_at IS NOT NULL;
