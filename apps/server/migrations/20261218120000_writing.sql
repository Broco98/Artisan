ALTER TABLE categories ADD COLUMN position bigint;
UPDATE categories SET position = number;
ALTER TABLE categories ALTER COLUMN position SET NOT NULL;
ALTER TABLE categories ALTER COLUMN position SET DEFAULT 0;

ALTER TABLE posts ADD COLUMN cover text, ADD COLUMN published_cover text, ADD COLUMN search_text text NOT NULL DEFAULT '';

CREATE FUNCTION artisan_initial_text(node jsonb) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE node->>'type'
        WHEN 'text' THEN node->>'text'
        WHEN 'figure' THEN node->'attrs'->>'caption'
        WHEN 'hardBreak' THEN ' '
        ELSE (SELECT string_agg(artisan_initial_text(child),
                CASE WHEN node->>'type' IN ('paragraph','heading','codeBlock') THEN '' ELSE ' ' END ORDER BY ord)
              FROM jsonb_array_elements(node->'content') WITH ORDINALITY AS items(child,ord))
    END
$$;

UPDATE posts SET search_text = coalesce(artisan_initial_text(body),''),
    cover = jsonb_path_query_first(body, '$.content[*] ? (@.type == "figure").attrs.src') #>> '{}',
    published_cover = jsonb_path_query_first(published_body, '$.content[*] ? (@.type == "figure").attrs.src') #>> '{}';

DROP FUNCTION artisan_initial_text(jsonb);
ALTER TABLE posts ALTER COLUMN has_changes SET EXPRESSION AS (
    state = 'public' AND (title,body,category_id,cover)
        IS DISTINCT FROM (published_title,published_body,published_category_id,published_cover)
);
CREATE INDEX posts_blog_created ON posts (blog_id, created_at DESC, id DESC);
