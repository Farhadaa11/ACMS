// هستهٔ انتخاب هوشمند نوبت؛ بدون وابستگی به دیتابیس.
export const APPOINTMENT_ELIGIBLE_STATUSES = [
  'DOCUMENTS_COMPLETED',
  'EXPERT_APPROVED',
  'MANAGER_APPROVED',
  'IN_PROGRESS',
] as const;

export type AppointmentCandidate = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  remaining: number;
  serviceId: string | null;
};

export type SmartPreference = {
  serviceId?: string | null;
  preferredDate?: string;
  period?: 'MORNING' | 'AFTERNOON' | 'ANY';
};

const dateOnly = (d: Date) => d.toISOString().slice(0, 10);

export function isAppointmentEligible(status: string) {
  return (APPOINTMENT_ELIGIBLE_STATUSES as readonly string[]).includes(status);
}

/**
 * انتخاب قطعی و قابل توضیح: ابتدا روز ترجیحی، سپس تطبیق خدمت، سپس بازهٔ زمانی
 * و در نهایت زودترین زمان را ترجیح می‌دهد. هیچ انتخاب تصادفی وجود ندارد.
 */
export function rankAppointmentCandidates(
  candidates: AppointmentCandidate[],
  preference: SmartPreference = {},
) {
  const preferredDate = preference.preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(preference.preferredDate)
    ? preference.preferredDate
    : null;

  const score = (c: AppointmentCandidate) => {
    let s = 0;
    if (preferredDate) {
      const day = dateOnly(c.startsAt);
      if (day === preferredDate) s += 1000;
      else {
        const delta = Math.abs(new Date(day + 'T00:00:00Z').getTime() - new Date(preferredDate + 'T00:00:00Z').getTime());
        s -= Math.min(500, Math.floor(delta / 86_400_000) * 20);
      }
    }
    if (preference.serviceId && c.serviceId === preference.serviceId) s += 500;
    if (preference.period && preference.period !== 'ANY') {
      const h = c.startsAt.getUTCHours();
      const morning = h < 12;
      if ((preference.period === 'MORNING' && morning) || (preference.period === 'AFTERNOON' && !morning)) s += 100;
    }
    // ظرفیت باقی‌مانده بیشتر، در تعارض برابر، ریسک پر شدن را کاهش می‌دهد.
    s += Math.min(20, c.remaining);
    // زودترین زمان برندهٔ نهایی است.
    s -= c.startsAt.getTime() / 1e13;
    return s;
  };

  return [...candidates]
    .filter(c => c.remaining > 0)
    .sort((a, b) => score(b) - score(a));
}
