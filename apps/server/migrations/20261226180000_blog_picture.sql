UPDATE blogs
SET description = concat_ws(E'\n', nullif(tagline, ''), nullif(description, ''));

ALTER TABLE blogs
    DROP COLUMN tagline,
    ADD COLUMN picture_file_name text,
    ADD CONSTRAINT blogs_picture FOREIGN KEY (id, picture_file_name) REFERENCES images (blog_id, file_name);

ALTER TYPE image_use_kind ADD VALUE 'blog_profile';

ALTER TABLE image_uses
    DROP CONSTRAINT image_uses_document,
    ADD CONSTRAINT image_uses_document CHECK (
        (kind = 'card') = (card_id IS NOT NULL)
        AND (kind IN ('post_body', 'post_published')) = (post_id IS NOT NULL)
    );
