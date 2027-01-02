export const FIND_TRANSACTION_CATEGORY_PATHS = `
  WITH RECURSIVE ancestry AS (
    SELECT id AS "selectedId", id, parent_id, ARRAY[id] AS path, false AS "hasCycle"
    FROM categories
    WHERE user_id = $1 AND id = ANY($2::int[])
    UNION ALL
    SELECT ancestry."selectedId", parent.id, parent.parent_id,
           ancestry.path || parent.id, parent.id = ANY(ancestry.path)
    FROM ancestry
    JOIN categories parent ON parent.id = ancestry.parent_id AND parent.user_id = $1
    WHERE NOT ancestry."hasCycle"
  )
  SELECT ancestry."selectedId", ancestry."hasCycle", node.id,
         node.parent_id AS "parentId", node.name, node.description,
         node.color, node.icon, node.archived_at IS NOT NULL AS "isArchived"
  FROM ancestry
  JOIN categories node ON node.id = ancestry.id AND node.user_id = $1
`;
