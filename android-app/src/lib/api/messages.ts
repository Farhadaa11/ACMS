import { apiRequest } from './client';

export type CitizenMessage = { id: string; requestId: string | null; trackingCode: string | null; body: string; createdAt: string };
export type CitizenMessagesResponse = { items: CitizenMessage[] };

function parseMessages(value: unknown): CitizenMessagesResponse {
  if (!value || typeof value !== 'object' || !Array.isArray((value as any).items)) throw new Error('ساختار پیام‌ها معتبر نیست.');
  const items = (value as any).items;
  if (items.length > 50) throw new Error('تعداد پیام‌ها از حد مجاز بیشتر است.');
  return { items: items.map((item: any) => {
    if (!item || typeof item.id !== 'string' || typeof item.body !== 'string' || typeof item.createdAt !== 'string' || (item.requestId !== null && typeof item.requestId !== 'string') || (item.trackingCode != null && typeof item.trackingCode !== 'string')) throw new Error('پیام نامعتبر است.');
    const date = new Date(item.createdAt);
    if (!Number.isFinite(date.getTime()) || item.body.length > 1000) throw new Error('پیام نامعتبر است.');
    return { id: item.id, requestId: item.requestId, trackingCode: typeof item.trackingCode === 'string' ? item.trackingCode : null, body: item.body, createdAt: date.toISOString() };
  }) };
}
/** Fetch only the citizen's message feed, rather than loading the full account payload. */
export async function getCitizenMessages(): Promise<CitizenMessagesResponse> {
  return apiRequest<unknown>('/api/mobile/messages').then(parseMessages);
}
