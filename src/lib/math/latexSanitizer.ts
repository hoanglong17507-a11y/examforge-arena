/**
 * Khôi phục các ký tự điều khiển JSON bị nuốt khi parse chuỗi LaTeX
 * (ví dụ: \f -> \frac, \t -> \theta/\times/\text, \b -> \beta/\begin, \r -> \right/\rho),
 * đồng thời chuẩn hóa delimiter \[...\] / \(...\) và đóng dấu $ lẻ.
 */
export function sanitizeLatexInJson(raw: string): string {
  if (!raw) return '';

  let text = raw
    // Khôi phục ký tự điều khiển do thiếu double-escape trong JSON
    .replace(/\u000c(?=[a-zA-Z])/g, '\\f')
    .replace(/\u0008(?=[a-zA-Z])/g, '\\b')
    .replace(
      /\t(?=(?:heta|imes|ext|au|an|o|op|riangle|ilde|frac))/g,
      '\\t'
    )
    .replace(/\r(?=(?:ight|ho|m|angle|ec|ad))/g, '\\r')
    // Chuẩn hóa delimiter LaTeX kiểu \[...\] và \(...\) sang $$...$$ và $...$
    .replace(/\\\[((?:[\s\S]*?))\\\]/g, (_, inner: string) => `$$${inner}$$`)
    .replace(/\\\(((?:[\s\S]*?))\\\)/g, (_, inner: string) => `$${inner}$`);

  // Cân bằng dấu $$ nếu bị lẻ
  const doubleDollarMatches = text.match(/(?<!\\)\$\$/g);
  if (doubleDollarMatches && doubleDollarMatches.length % 2 === 1) {
    text = `${text}$$`;
  }

  // Cân bằng dấu $ đơn (bỏ qua $$ và \$)
  const strippedBlocks = text
    .replace(/(?<!\\)\$\$[\s\S]*?(?<!\\)\$\$/g, ' ')
    .replace(/\\\$/g, ' ');
  const singleDollars = strippedBlocks.match(/\$/g);
  if (singleDollars && singleDollars.length % 2 === 1) {
    text = `${text}$`;
  }

  return text;
}

export function sanitizeLatexMarkdown(raw: string): string {
  return sanitizeLatexInJson(raw);
}

/**
 * Kiểm tra sơ bộ xem chuỗi có dấu ngoặc nhọn { } hoặc delimiter $ chưa khớp
 * để bật cảnh báo trực quan nhẹ mà không làm crash giao diện.
 */
export function hasLikelyUnbalancedLatex(raw: string): boolean {
  if (!raw) return false;

  const mathSegments: string[] = [];
  const blockRegex = /(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$/g;
  let match: RegExpExecArray | null = null;
  let remaining = raw;

  while ((match = blockRegex.exec(raw)) !== null) {
    mathSegments.push(match[1]);
  }
  remaining = remaining.replace(blockRegex, ' ');

  const inlineRegex = /(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
  while ((match = inlineRegex.exec(remaining)) !== null) {
    mathSegments.push(match[1]);
  }

  const doubleCount = (raw.match(/(?<!\\)\$\$/g) ?? []).length;
  if (doubleCount % 2 === 1) return true;

  const withoutDoubles = raw.replace(/(?<!\\)\$\$/g, '');
  const singleCount = (withoutDoubles.match(/(?<!\\)\$/g) ?? []).length;
  if (singleCount % 2 === 1) return true;

  for (const seg of mathSegments) {
    let depth = 0;
    for (let i = 0; i < seg.length; i += 1) {
      const ch = seg[i];
      const prev = i > 0 ? seg[i - 1] : '';
      if (prev === '\\') continue;
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      if (depth < 0) return true;
    }
    if (depth !== 0) return true;
  }

  return false;
}
