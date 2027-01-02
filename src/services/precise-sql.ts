/** 精确属性 SQL 构造器（T-P1-11 B）：用 attributes 表精确匹配替代全表 ial LIKE。 */
export function exactAttributeExistsSql(attrName: string, attrValue = "true"): string {
    const name = String(attrName ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
    const value = String(attrValue ?? "").replace(/'/g, "''");
    if (!name) return "";
    return `SELECT b.id,b.content,b.hpath,b.box,b.updated FROM blocks b JOIN attributes u ON u.block_id=b.id AND u.name='${name}' AND u.value='${value}' WHERE b.type='d' ORDER BY b.updated DESC,b.id DESC LIMIT 500`;
}
