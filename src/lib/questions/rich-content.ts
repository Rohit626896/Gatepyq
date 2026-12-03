export interface SourceTableCell { text: string; header: boolean; rowSpan: number; colSpan: number }
export interface SourceTable { rows: SourceTableCell[][]; bordered: boolean }
export function sourceTableBlock(table: SourceTable) { return `:::question-table\n${JSON.stringify(table)}\n:::`; }
export function parseSourceTable(block: string): SourceTable | null {
  if (!block.startsWith(':::question-table\n') || !block.endsWith('\n:::')) return null;
  try {
    const table = JSON.parse(block.slice(':::question-table\n'.length, -4));
    if (!Array.isArray(table.rows) || !table.rows.length || table.rows.length > 100 || typeof table.bordered !== 'boolean') return null;
    for (const row of table.rows) {
      if (!Array.isArray(row) || !row.length || row.length > 100) return null;
      for (const cell of row) if (typeof cell.text !== 'string' || typeof cell.header !== 'boolean'
        || !Number.isInteger(cell.rowSpan) || cell.rowSpan < 1 || cell.rowSpan > 100
        || !Number.isInteger(cell.colSpan) || cell.colSpan < 1 || cell.colSpan > 100) return null;
    }
    return table;
  } catch { return null; }
}
export function richContentBlocks(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split(/(:::question-table\n[^\n]*\n:::|```[\s\S]*?```)/g)
    .flatMap(part => part.startsWith(':::question-table\n') || part.startsWith('```') ? [part] : part.split(/\n\n/)).filter(part => part.trim());
}
