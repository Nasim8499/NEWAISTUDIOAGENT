export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'text/plain'];
export function validateDocument(file: { size: number; type: string }) {
  if (!file.size) return 'The file is empty.';
  if (file.size > MAX_DOCUMENT_BYTES) return 'Maximum file size is 20 MB.';
  if (!DOCUMENT_TYPES.includes(file.type)) return 'Choose a PDF, JPG, PNG or TXT file.';
  return null;
}
export function weeklyCounts(events: { event: string; created_at: string }[], now = Date.now()) {
  const since = now - 7 * 86400000;
  const recent = events.filter(e => new Date(e.created_at).getTime() >= since && new Date(e.created_at).getTime() <= now);
  return { start: recent.filter(e => e.event === 'start').length, complete: recent.filter(e => e.event === 'complete').length, fail: recent.filter(e => e.event === 'fail').length };
}
export function canReviewAll(roles: string[]) { return roles.includes('admin') || roles.includes('staff'); }
