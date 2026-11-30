const STATUS_MESSAGES = {
  400: 'درخواست نامعتبر است. اطلاعات را بررسی کنید.',
  401: 'نشست شما معتبر نیست. دوباره وارد شوید.',
  403: 'اجازه دسترسی به این بخش را ندارید.',
  404: 'اطلاعات مورد نظر پیدا نشد.',
  409: 'اطلاعات تغییر کرده است. صفحه را تازه‌سازی کنید.',
  413: 'حجم فایل یا درخواست بیش از حد مجاز است.',
  422: 'اطلاعات ارسال‌شده قابل قبول نیست.',
  429: 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.',
};

export function classifyApiFailure(error) {
  if (error?.name === 'AbortError' || error?.code === 'TIMEOUT') {
    return { kind: 'timeout', code: 'TIMEOUT', message: 'زمان پاسخ سرور به پایان رسید. دوباره تلاش کنید.' };
  }
  if (typeof error?.status === 'number' && error.status > 0) {
    const status = error.status;
    return {
      kind: status === 401 ? 'auth' : status === 403 ? 'forbidden' : status === 429 ? 'rate_limit' : status >= 500 ? 'server' : 'http',
      code: error?.payload?.code || `HTTP_${status}`,
      message: STATUS_MESSAGES[status] || (status >= 500 ? 'سرور موقتاً در دسترس نیست.' : 'در انجام درخواست خطایی رخ داد.'),
    };
  }
  if (error instanceof TypeError || error?.code === 'NETWORK') {
    return { kind: 'network', code: 'NETWORK', message: 'اتصال به سرور برقرار نشد. اینترنت و نشانی سرور را بررسی کنید.' };
  }
  return { kind: 'unknown', code: 'UNKNOWN', message: 'خطای غیرمنتظره رخ داد. دوباره تلاش کنید.' };
}


export function userFacingApiError(error) {
  return classifyApiFailure(error).message;
}
