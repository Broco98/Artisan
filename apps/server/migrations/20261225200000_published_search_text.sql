ALTER TABLE posts ADD COLUMN published_search_text text NOT NULL DEFAULT '';

CREATE FUNCTION artisan_published_text(node jsonb) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE node->>'type'
        WHEN 'text' THEN node->>'text'
        WHEN 'figure' THEN node->'attrs'->>'caption'
        WHEN 'hardBreak' THEN ' '
        ELSE (SELECT string_agg(artisan_published_text(child),
                CASE WHEN node->>'type' IN ('paragraph','heading','codeBlock') THEN '' ELSE ' ' END ORDER BY ord)
              FROM jsonb_array_elements(node->'content') WITH ORDINALITY AS items(child,ord))
    END
$$;

UPDATE posts SET published_search_text = coalesce(artisan_published_text(published_body), '')
WHERE published_body IS NOT NULL;

DROP FUNCTION artisan_published_text(jsonb);
