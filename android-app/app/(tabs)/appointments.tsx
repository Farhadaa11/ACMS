import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../src/ui/Screen';
import { ACMSCard } from '../../src/ui/ACMSCard';
import { ACMSButton } from '../../src/ui/ACMSButton';
import { getAppointmentSlots, listMyAppointments, recommendAppointment, bookAppointment, cancelAppointment, rescheduleAppointment, type AppointmentSlot, type AppointmentBooking } from '../../src/lib/api/appointments';
import { color, branding } from '../../src/ui/theme';
import { Emblem } from '../../src/components/branding';

const GREEN = '#0b6b45';
const CONSULATE_ID = process.env.EXPO_PUBLIC_ACMS_CONSULATE_ID?.trim() || '';
function validDate(value: string): boolean { const d = new Date(value); return Number.isFinite(d.getTime()); }
function formatDate(value: string): string { if (!validDate(value)) return 'تاریخ نامعتبر'; return new Date(value).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }); }
function validSlot(slot: AppointmentSlot): boolean { return Boolean(slot?.id && validDate(slot.startsAt) && validDate(slot.endsAt) && new Date(slot.endsAt).getTime() > new Date(slot.startsAt).getTime() && Number.isFinite(slot.remaining) && slot.remaining >= 0); }

export default function Appointments() {
  const [slots, setSlots] = useState<AppointmentSlot[]>([]);
  const [bookings, setBookings] = useState<AppointmentBooking[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [changingReference, setChangingReference] = useState<string | null>(null);
  const [selectedBookingRef, setSelectedBookingRef] = useState<string>('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const configured = useMemo(() => /^[a-zA-Z0-9_-]{5,128}$/.test(CONSULATE_ID), []);

  const refresh = useCallback(async () => {
    if (!configured) { setError('شناسه نمایندگی در تنظیمات برنامه تعریف نشده یا معتبر نیست.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const [slotData, bookingData] = await Promise.all([getAppointmentSlots({ consulateId: CONSULATE_ID, days: 14 }), listMyAppointments()]);
      setSlots(Array.isArray(slotData) ? slotData.filter(validSlot).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)) : []);
      setBookings(Array.isArray(bookingData) ? bookingData.filter(x => x && typeof x.reference === 'string' && validDate(x.startsAt) && validDate(x.endsAt)) : []);
    } catch (e) { setError(e instanceof Error ? e.message : 'دریافت نوبت‌ها ناموفق بود.'); }
    finally { setBusy(false); }
  }, [configured]);
  useEffect(() => { void refresh(); }, [refresh]);

  const recommend = async () => {
    if (!configured) { setError('شناسه نمایندگی در تنظیمات برنامه تعریف نشده یا معتبر نیست.'); return; }
    setBusy(true); setError(''); setNotice('');
    try { const result = await recommendAppointment({ consulateId: CONSULATE_ID, period: 'ANY' }); const items = Array.isArray(result?.recommendations) ? result.recommendations.filter(validSlot) : []; if (items.length) { setSlots(items); setSelected(''); setNotice('زمان‌های پیشنهادی سرور دریافت شدند.'); } else setNotice('در حال حاضر زمان پیشنهادی موجود نیست.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'پیشنهاد نوبت دریافت نشد.'); }
    finally { setBusy(false); }
  };
  const reschedule = async () => {
    const item = bookings.find(b => b.reference === selectedBookingRef);
    if (!item?.id || !selected) { setError('نوبت و زمان جدید را انتخاب کنید.'); return; }
    setChangingReference(item.reference); setError(''); setNotice('');
    try { const result = await rescheduleAppointment(item.id, selected); setSelected(''); setSelectedBookingRef(''); await refresh(); setNotice(`نوبت جابه‌جا شد: ${formatDate(result.startsAt)}`); }
    catch (e) { setError(e instanceof Error ? e.message : 'جابه‌جایی نوبت ناموفق بود.'); }
    finally { setChangingReference(null); }
  };
  const cancel = async (item: AppointmentBooking) => {
    if (!item.id) { setError('شناسه نوبت در پاسخ سرور وجود ندارد؛ امکان لغو از اپ فراهم نیست.'); return; }
    setChangingReference(item.reference); setError(''); setNotice('');
    try { await cancelAppointment(item.id); await refresh(); setNotice(`نوبت ${item.reference} لغو شد.`); }
    catch (e) { setError(e instanceof Error ? e.message : 'لغو نوبت ناموفق بود.'); }
    finally { setChangingReference(null); }
  };
  const book = async () => {
    if (!selected) { setNotice('ابتدا یک زمان را انتخاب کنید.'); return; }
    setBookingBusy(true); setError(''); setNotice('');
    try { const result = await bookAppointment({ slotId: selected }); if (!result || typeof result.reference !== 'string') throw new Error('پاسخ رزرو سرور معتبر نیست.'); setSelected(''); await refresh(); setNotice(`رزرو ثبت شد. کد: ${result.reference}`); }
    catch (e) { setError(e instanceof Error ? e.message : 'ثبت رزرو ناموفق بود.'); }
    finally { setBookingBusy(false); }
  };
  return <Screen title="نوبت‌دهی" subtitle="زمان‌های آزاد و رزروهای شما از API سرور دریافت می‌شوند؛ رزرو نهایی نیازمند ورود معتبر است.">
    <View style={s.appointmentHeader}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /></View>
    {!configured ? <ACMSCard title="تنظیمات نمایندگی لازم است"><Text style={s.body}>برای استفاده از نوبت‌دهی، مقدار EXPO_PUBLIC_ACMS_CONSULATE_ID باید در فایل تنظیمات محیطی وارد شود. شناسه حدس زده نمی‌شود.</Text></ACMSCard> : null}
    {error ? <ACMSCard title="خطا"><Text style={s.error}>{error}</Text><ACMSButton label="تلاش دوباره" onPress={() => void refresh()} disabled={busy} /></ACMSCard> : null}
    {notice ? <ACMSCard title="پیام"><Text style={s.notice}>{notice}</Text></ACMSCard> : null}
    <ACMSCard title="زمان‌های آزاد"><View style={s.buttons}><ACMSButton label="تازه‌سازی" onPress={() => void refresh()} disabled={busy} /><ACMSButton label="پیشنهاد زمان" onPress={() => void recommend()} disabled={busy} /></View>
      {busy ? <View style={s.loading}><ActivityIndicator color={GREEN} /><Text style={s.body}>در حال دریافت...</Text></View> : null}
      {!busy && slots.length === 0 ? <Text style={s.body}>زمان آزاد قابل نمایش پیدا نشد.</Text> : null}
      {slots.map(slot => <Pressable key={slot.id} onPress={() => setSelected(slot.id)} accessibilityRole="button" accessibilityState={{ selected: selected === slot.id }} style={[s.slot, selected === slot.id && s.slotSelected]}><View style={s.slotHeader}><Text style={[s.slotTitle, selected === slot.id && s.selectedText]}>{formatDate(slot.startsAt)}</Text><Text style={[s.slotCount, selected === slot.id && s.selectedText]}>ظرفیت: {slot.remaining.toLocaleString('fa-IR')}</Text></View><Text style={[s.body, selected === slot.id && s.selectedText]}>پایان: {formatDate(slot.endsAt)}</Text>{selected === slot.id ? <Text style={s.selectedTag}>انتخاب‌شده</Text> : null}</Pressable>)}
      <ACMSButton label="ثبت رزرو زمان انتخاب‌شده" onPress={() => void book()} loading={bookingBusy} disabled={!selected || busy || !!selectedBookingRef} />
      {selectedBookingRef ? <ACMSButton label="تغییر نوبت انتخاب‌شده" variant="secondary" onPress={() => void reschedule()} loading={!!changingReference} disabled={!selected || busy || bookingBusy || !!changingReference} /> : null}
    </ACMSCard>
    <ACMSCard title="نوبت‌های من"><ACMSButton label="به‌روزرسانی رزروها" onPress={() => void refresh()} disabled={busy} />{bookings.length === 0 ? <Text style={s.body}>رزروی برای نمایش دریافت نشده است.</Text> : bookings.map(item => <View key={item.reference}><Pressable onPress={() => { setSelectedBookingRef(selectedBookingRef === item.reference ? '' : item.reference); setSelected(''); }} accessibilityRole="button" accessibilityState={{ selected: selectedBookingRef === item.reference }} style={[s.booking, selectedBookingRef === item.reference && s.bookingSelected]}><Text style={s.bookingRef}>{item.reference}{selectedBookingRef === item.reference ? ' · انتخاب‌شده برای تغییر' : ''}</Text><Text style={s.body}>{formatDate(item.startsAt)} تا {formatDate(item.endsAt)}</Text></Pressable><ACMSButton label={changingReference === item.reference ? 'در حال لغو...' : 'لغو نوبت'} variant="secondary" onPress={() => void cancel(item)} disabled={busy || bookingBusy || changingReference !== null || !item.id} loading={changingReference === item.reference} /></View>)}</ACMSCard>
  </Screen>;
}
const s = StyleSheet.create({ body: { color: '#52645a', fontSize: 13, lineHeight: 21, marginTop: 8 }, error: { color: '#b42318', fontSize: 13, lineHeight: 21 }, notice: { color: GREEN, fontSize: 13, lineHeight: 21 }, buttons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, loading: { padding: 12, alignItems: 'center', gap: 8 }, slot: { borderWidth: 1, borderColor: '#dce6e0', borderRadius: 14, padding: 12, marginTop: 10, backgroundColor: '#fbfdfc' }, slotSelected: { borderColor: GREEN, backgroundColor: GREEN }, slotHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }, slotTitle: { fontWeight: '900', color: '#14251c' }, slotCount: { fontWeight: '700', color: '#53645b', fontSize: 12 }, selectedText: { color: '#fff' }, selectedTag: { color: '#fff', fontWeight: '900', marginTop: 8 }, booking: { borderTopWidth: 1, borderTopColor: '#e5ece8', paddingVertical: 10, marginTop: 8 }, bookingSelected: { backgroundColor: '#e8f4ed', paddingHorizontal: 10, borderRadius: 10 }, bookingRef: { color: '#14251c', fontWeight: '900' }, appointmentHeader: { alignItems: 'center', marginTop: 8 } });
