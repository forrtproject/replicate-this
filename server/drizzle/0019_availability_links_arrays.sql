-- Each availability item now holds a list of links rather than a single one.
UPDATE "nominations" SET "availability_links" = (
  SELECT jsonb_object_agg(key, CASE WHEN jsonb_typeof(value) = 'string' THEN jsonb_build_array(value) ELSE value END)
  FROM jsonb_each("availability_links")
)
WHERE jsonb_typeof("availability_links") = 'object' AND "availability_links" <> '{}'::jsonb;
