/** Small input guards. Server-side validation remains mandatory. */
export function assertSafeIdentifier(value: string): string {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(value)) throw new Error('Invalid identifier');
  return value;
}
export function assertUploadMetadata(file: { name: string; size: number; type: string }, maxBytes: number, allowedMime: readonly string[]): void {
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > maxBytes) throw new Error('UPLOAD_SIZE_INVALID');
  if (!allowedMime.includes(file.type.toLowerCase())) throw new Error('UPLOAD_MIME_NOT_ALLOWED');
  if (file.name.length > 180 || /[\\/\\\\\0]/.test(file.name)) throw new Error('UPLOAD_FILENAME_INVALID');
}
