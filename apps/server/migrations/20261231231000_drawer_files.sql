CREATE TYPE drawer AS ENUM ('memory', 'ai_settings');

CREATE SEQUENCE drawer_file_versions;

CREATE TABLE drawer_files (
    id         uuid        PRIMARY KEY,
    blog_id    uuid        NOT NULL REFERENCES blogs (id) ON DELETE CASCADE,
    drawer     drawer      NOT NULL,
    path       text        COLLATE "C" NOT NULL,
    body       text        NOT NULL,
    version    bigint      NOT NULL DEFAULT nextval('drawer_file_versions'),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);

ALTER SEQUENCE drawer_file_versions OWNED BY drawer_files.version;

CREATE UNIQUE INDEX drawer_files_path ON drawer_files (blog_id, drawer, path);
