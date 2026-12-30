export const FIND_CATEGORY_TREE = `
  WITH RECURSIVE matches AS (
    SELECT id, parent_id, normalized_name
    FROM categories
    WHERE user_id = $1
      AND strpos(normalized_name, lower(btrim(regexp_replace(
        public.unaccent('public.unaccent'::regdictionary, $2::text),
        '[[:space:]]+', ' ', 'g'
      )))) > 0
  ), page AS (
    SELECT id, parent_id
    FROM matches
    ORDER BY normalized_name, id
    LIMIT $3 OFFSET $4
  ), ancestry AS (
    SELECT id, parent_id, ARRAY[id] AS path, false AS has_cycle FROM page
    UNION ALL
    SELECT parent.id, parent.parent_id, ancestry.path || parent.id,
           parent.id = ANY(ancestry.path)
    FROM ancestry
    JOIN categories parent ON parent.id = ancestry.parent_id AND parent.user_id = $1
    WHERE NOT ancestry.has_cycle
  ), nodes AS (
    SELECT category.normalized_name, category.id, page.id IS NOT NULL AS on_page,
           jsonb_build_object(
             'id', category.id,
             'parentId', category.parent_id,
             'name', category.name,
             'description', category.description,
             'color', category.color,
             'icon', category.icon,
             'isArchived', category.archived_at IS NOT NULL
           ) AS node
    FROM (SELECT DISTINCT id FROM ancestry) visited
    JOIN categories category ON category.id = visited.id AND category.user_id = $1
    LEFT JOIN page ON page.id = visited.id
  )
  SELECT
    COALESCE(jsonb_agg(node ORDER BY normalized_name, id) FILTER (WHERE on_page), '[]') AS data,
    COALESCE(jsonb_agg(node ORDER BY normalized_name, id) FILTER (WHERE NOT on_page), '[]') AS ancestors,
    (SELECT COUNT(*)::int FROM matches) AS total,
    EXISTS (SELECT FROM ancestry WHERE has_cycle) AS "hasCycle"
  FROM nodes
`;

export const CHECK_CATEGORY_PARENT = `
  WITH RECURSIVE ancestry AS (
    SELECT id, parent_id, ARRAY[id] AS path, false AS has_cycle
    FROM categories
    WHERE user_id = $1 AND id = $2 AND archived_at IS NULL
    UNION ALL
    SELECT parent.id, parent.parent_id, ancestry.path || parent.id,
           parent.id = ANY(ancestry.path)
    FROM ancestry
    JOIN categories parent ON parent.id = ancestry.parent_id AND parent.user_id = $1
    WHERE NOT ancestry.has_cycle
  )
  SELECT COUNT(*) > 0 AS "parentFound",
         COALESCE(bool_or(has_cycle OR id = $3::int), false) AS "hasCycle"
  FROM ancestry
`;
