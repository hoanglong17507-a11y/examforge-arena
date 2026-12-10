/**
 * Tạo ID duy nhất an toàn cho cả môi trường HTTPS, localhost và HTTP LAN trên điện thoại
 * (nơi `crypto.randomUUID` có thể không tồn tại do không phải secure context).
 */
export function createId(prefix: string): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${timePart}-${randPart}`;
}
