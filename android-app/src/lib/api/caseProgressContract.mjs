const MAX_TEXT = 240;
const safeText = (value, max = MAX_TEXT) => typeof value === 'string' && value.length <= max;
const safeDisplayText = (value, max = MAX_TEXT) => safeText(value, max) && !/[\u0000-\u001f\u007f]/.test(value);
export function safeDocumentPath(href) {
  if (typeof href !== 'string' || href.length > 2048 || !href.startsWith('/') || href.startsWith('//') || href.includes('\\')) throw new Error('آدرس سند نامعتبر است.');
  let decoded;
  try { decoded = href; for (let i = 0; i < 3; i++) decoded = decodeURIComponent(decoded); } catch { throw new Error('آدرس سند نامعتبر است.'); }
  const path = decoded.split(/[?#]/, 1)[0];
  if (path.split('/').some(segment => segment === '.' || segment === '..') || /[\u0000-\u001f]/.test(decoded)) throw new Error('آدرس سند نامعتبر است.');
  return href;
}
export function parseCaseProgress(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('ساختار پاسخ پیگیری پرونده معتبر نیست.');
  const v = value;
  if (!safeDisplayText(v.trackingCode, 64) || !v.trackingCode.trim() || !safeDisplayText(v.serviceTitle, 240) || !v.serviceTitle.trim()) throw new Error('ساختار پاسخ پیگیری پرونده معتبر نیست.');
  if (v.status !== undefined && !safeDisplayText(v.status, 80)) throw new Error('وضعیت پرونده معتبر نیست.');
  if (v.paymentStatus !== undefined && !safeDisplayText(v.paymentStatus, 80)) throw new Error('وضعیت پرداخت معتبر نیست.');
  if (v.canProceedToPayment !== undefined && typeof v.canProceedToPayment !== 'boolean') throw new Error('وضعیت امکان پرداخت معتبر نیست.');
  if (v.missingDocs !== undefined && (!Array.isArray(v.missingDocs) || v.missingDocs.length > 100)) throw new Error('فهرست مدارک ناقص یا نامعتبر است.');
  const missingDocKeys = new Set();
  const missingDocs = (v.missingDocs ?? []).map(item => {
    if (!item || typeof item !== 'object' || !safeDisplayText(item.category, 64) || !item.category.trim() || !safeDisplayText(item.label, 200) || !item.label.trim() || !safeDisplayText(item.state, 64) || !item.state.trim()) throw new Error('جزئیات مدرک نامعتبر است.');
    const key = item.category.trim().toLowerCase();
    if (missingDocKeys.has(key)) throw new Error('مدرک تکراری در فهرست پاسخ وجود دارد.');
    missingDocKeys.add(key);
    return { category: item.category, label: item.label, state: item.state };
  });
  if (v.events !== undefined && (!Array.isArray(v.events) || v.events.length > 50)) throw new Error('فهرست رویدادهای پرونده نامعتبر است.');
  const events = (v.events ?? []).map(item => {
    if (!item || typeof item !== 'object' || !safeDisplayText(item.status, 80) || !item.status.trim()
      || !safeDisplayText(item.createdAt, 40) || !Number.isFinite(Date.parse(item.createdAt))) {
      throw new Error('رویداد وضعیت پرونده نامعتبر است.');
    }
    return { status: item.status, createdAt: item.createdAt };
  });
  if (v.pdfs !== undefined && (!Array.isArray(v.pdfs) || v.pdfs.length > 20)) throw new Error('فهرست اسناد قابل دریافت نامعتبر است.');
  const pdfKeys = new Set();
  const pdfs = (v.pdfs ?? []).map(item => {
    if (!item || typeof item !== 'object' || !safeDisplayText(item.key, 64) || !item.key.trim() || !safeDisplayText(item.label, 200) || !item.label.trim() || typeof item.href !== 'string') throw new Error('اطلاعات سند قابل دریافت نامعتبر است.');
    const key = item.key.trim().toLowerCase();
    if (pdfKeys.has(key)) throw new Error('کلید سند تکراری است.');
    pdfKeys.add(key);
    return { key: item.key, label: item.label, href: safeDocumentPath(item.href) };
  });
  return { ...v, missingDocs, events, pdfs };
}
