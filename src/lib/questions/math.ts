export type InlinePart = { type: 'text'; value: string } | { type: 'math'; value: string; display: boolean };

// A dollar inside a TeX group (for example \text{MOV $R_1$}) or an escaped
// dollar is part of the expression, rather than its closing delimiter.
export function splitInlineMath(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let plainStart = 0;
  for (let start = 0; start < text.length; start++) {
    if (text[start] === '\\') { start++; continue; }
    if (text[start] !== '$') continue;
    const display = text[start + 1] === '$';
    const width = display ? 2 : 1;
    let depth = 0;
    let end = start + width;
    for (; end < text.length; end++) {
      const char = text[end];
      if (char === '\\') { end++; continue; }
      if (char === '{') depth++;
      else if (char === '}') depth = Math.max(0, depth - 1);
      else if (char === '$' && depth === 0 && (!display || text[end + 1] === '$')) break;
    }
    if (end >= text.length || end === start + width) continue;
    if (start > plainStart) parts.push({ type: 'text', value: text.slice(plainStart, start) });
    parts.push({ type: 'math', value: text.slice(start + width, end), display });
    start = end + width - 1;
    plainStart = start + 1;
  }
  if (plainStart < text.length) parts.push({ type: 'text', value: text.slice(plainStart) });
  return parts;
}
