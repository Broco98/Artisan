ALTER TABLE owners ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE password_setups (
    owner_id   uuid        PRIMARY KEY REFERENCES owners (id) ON DELETE CASCADE,
    blog_id    uuid        NOT NULL REFERENCES blogs (id) ON DELETE CASCADE,
    code_hash  bytea       NOT NULL,
    expires_at timestamptz NOT NULL
);

CREATE INDEX password_setups_blog_id ON password_setups (blog_id);
