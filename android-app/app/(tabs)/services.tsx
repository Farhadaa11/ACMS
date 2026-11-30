import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Switch, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../src/ui/Screen';
import { ACMSButton } from '../../src/ui/ACMSButton';
import { ErrorState } from '../../src/ui/ErrorState';
import { SkeletonList } from '../../src/ui/Skeleton';
import { Stepper } from '../../src/ui/Stepper';
import { color, radius, type, dir, rowDir, MIN_TOUCH } from '../../src/ui/theme';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import { useServices } from '../../src/lib/state/queries';
import { parseServiceFormSchema, type ConsularService, type FormField } from '../../src/lib/api/serviceCatalog';
import { createApplication } from '../../src/lib/api/applications';
import { validateServiceForm, buildRequestDraft, type ServiceFormErrors } from '../../src/lib/security/serviceFormValidation';
import { saveServiceDraft, loadServiceDraft, deleteServiceDraft } from '../../src/lib/security/serviceFormDraftStorage';
import { filterServices, chunkFields } from '../../src/lib/api/serviceDiscovery.mjs';

const FIELDS_PER_STEP = 4;
function FieldInput({ field, value, error, rtl, onChange }: { field: FormField; value: unknown; error?: string; rtl: boolean; onChange: (v: unknown) => void }) {
  const label = `${field.label}${field.required ? ' *' : ''}`;
  return <View style={s.field}>
    {field.type === 'checkbox'
      ? <View style={[s.switchRow, rowDir(rtl)]}><Text style={[s.label, { flex: 1 }, dir(rtl)]}>{label}</Text><Switch value={value === true} onValueChange={onChange} trackColor={{ true: color.brand }} accessibilityLabel={field.label} /></View>
      : <>
        <Text style={[s.label, dir(rtl)]}>{label}</Text>
        {field.type === 'select'
          ? <View style={[s.options, rowDir(rtl)]}>{(field.options || []).map((o) => <Pressable key={o} accessibilityRole="radio" accessibilityState={{ selected: value === o }} onPress={() => onChange(o)} style={[s.option, value === o && s.optionOn]}><Text style={[s.optionText, value === o && { color: color.onBrand }]}>{o}</Text></Pressable>)}</View>
          : <TextInput value={typeof value === 'string' ? value : ''} onChangeText={onChange} multiline={field.type === 'textarea'} accessibilityLabel={field.label}
              keyboardType={field.type === 'number' ? 'numeric' : 'default'} placeholder={field.type === 'date' ? 'YYYY-MM-DD' : undefined} style={[s.input, field.type === 'textarea' && s.multiline, error ? s.inputError : null, dir(field.type === 'number' || field.type === 'date' ? false : rtl)]} />}
      </>}
    {error ? <Text style={[s.error, dir(rtl)]} accessibilityRole="alert">{error}</Text> : null}
  </View>;
}

function ServiceDetail({ service, rtl, onBack }: { service: ConsularService; rtl: boolean; onBack: () => void }) {
  const fields = useMemo(() => parseServiceFormSchema(service.formSchema), [service]);
  const pages = useMemo(() => chunkFields(fields, FIELDS_PER_STEP) as FormField[][], [fields]);
  // 0 = information, 1..n = form pages, n+1 = review
  const steps = ['اطلاعات خدمت', ...pages.map((_, i) => `اطلاعات درخواست ${(i + 1).toLocaleString('fa-IR')}`), 'بررسی'];
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<ServiceFormErrors>({});
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ trackingCode: string; requestId: string; fee?: number } | null>(null);
  const set = (k: string, v: unknown) => { setValues((o) => ({ ...o, [k]: v })); setErrors((o) => { const n = { ...o }; delete n[k]; return n; }); };
  const isForm = step >= 1 && step <= pages.length;
  const isReview = step === steps.length - 1 && steps.length > 1;
  const next = () => {
    if (isForm) { const e = validateServiceForm(pages[step - 1], values); setErrors(e); if (Object.keys(e).length) return; }
    setStep((x) => Math.min(steps.length - 1, x + 1));
  };
  const draftOp = async (op: 'save' | 'load' | 'delete') => {
    try {
      if (op === 'save') { await saveServiceDraft(service.id, values); setNotice('پیش‌نویس در فضای امن دستگاه ذخیره شد.'); }
      else if (op === 'delete') { await deleteServiceDraft(service.id); setNotice('پیش‌نویس حذف شد.'); }
      else { const d = await loadServiceDraft(service.id); if (d) { setValues(d.values); setErrors({}); setNotice('پیش‌نویس بازیابی شد؛ اطلاعات را بررسی کنید.'); } else setNotice('پیش‌نویسی پیدا نشد.'); }
    } catch (e) { setNotice(e instanceof Error ? e.message : 'عملیات پیش‌نویس ناموفق بود.'); }
  };
  const reviewErrors = isReview ? validateServiceForm(fields, values) : {};
  const submit = async () => {
    if (!reviewOk || submitting || submitted) return;
    setSubmitting(true); setNotice('');
    try {
      const draft = buildRequestDraft(service.id, values, fields);
      const result = await createApplication(draft);
      setSubmitted(result);
      await deleteServiceDraft(service.id).catch(() => {});
      setNotice('درخواست با موفقیت در سامانه ثبت شد. کد پیگیری را نگه دارید.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'ثبت درخواست انجام نشد. دوباره تلاش کنید.');
    } finally { setSubmitting(false); }
  };
  const reviewOk = isReview && Object.keys(reviewErrors).length === 0;
  if (isReview && reviewOk) { try { buildRequestDraft(service.id, values, fields); } catch { /* shape guard only */ } }

  return <View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" onPress={onBack} style={s.back} hitSlop={8}><Ionicons name={rtl ? 'arrow-forward' : 'arrow-back'} size={20} color={color.brand} /><Text style={s.backText}>همه خدمات</Text></Pressable>
    <View style={s.card}>
      <Text style={[s.title, dir(rtl)]}>{service.title}</Text>
      <Text style={[s.code, dir(false)]}>{service.code}</Text>
      {steps.length > 1 ? <Stepper steps={steps} current={step} /> : null}
    </View>
    {step === 0 ? <View style={s.card}>
      <Text style={[s.body, dir(rtl)]}>{service.description || 'توضیحی برای این خدمت ثبت نشده است.'}</Text>
      <View style={[s.meta, rowDir(rtl)]}>
        <View style={s.metaBox}><Text style={s.metaLabel}>هزینه</Text><Text style={s.metaValue}>{typeof service.fee === 'number' ? service.fee.toLocaleString('fa-IR') : '—'}</Text></View>
        <View style={s.metaBox}><Text style={s.metaLabel}>زمان تقریبی</Text><Text style={s.metaValue}>{service.estimatedDays ? `${service.estimatedDays.toLocaleString('fa-IR')} روز` : '—'}</Text></View>
      </View>
      <Text style={[s.h, dir(rtl)]}>شرایط و مدارک لازم</Text>
      <Text style={[s.body, dir(rtl)]}>{service.requirements?.trim() || 'شرایط و مدارک تکمیلی در سامانه مشخص نشده است.'}</Text>
      {fields.length === 0 ? <Text style={[s.small, dir(rtl)]}>فرم ساختاری برای این خدمت در سرور تعریف نشده است.</Text> : null}
    </View> : null}
    {isForm ? <View style={s.card}>{pages[step - 1].map((f) => <FieldInput key={f.key} field={f} value={values[f.key]} error={errors[f.key]} rtl={rtl} onChange={(v) => set(f.key, v)} />)}</View> : null}
    {isReview ? <View style={s.card}>
      <Text style={[s.h, dir(rtl)]}>بررسی نهایی</Text>
      {fields.map((f) => <View key={f.key} style={[s.reviewRow, rowDir(rtl)]}><Text style={[s.small, { flex: 1 }, dir(rtl)]}>{f.label}</Text><Text style={[s.reviewVal, dir(rtl)]}>{f.type === 'checkbox' ? (values[f.key] === true ? 'بله' : 'خیر') : String(values[f.key] ?? '—')}</Text></View>)}
      {Object.keys(reviewErrors).length ? fields.filter((f) => reviewErrors[f.key]).map((f) => <Text key={f.key} style={[s.error, dir(rtl)]}>{f.label}: {reviewErrors[f.key]}</Text>) : null}
      <Text style={[s.notice, dir(rtl)]}>{submitted ? 'درخواست در سامانه ثبت شده است. کد پیگیری را برای مراجعات بعدی نگه دارید.' : reviewOk ? 'اطلاعات فرم کامل است. برای ثبت نهایی، درخواست به سامانه ACMS ارسال می‌شود و اعتبارسنجی اصلی سمت سرور انجام خواهد شد.' : 'برای ادامه، موارد بالا را اصلاح کنید.'}</Text>
      {submitted ? <View style={s.successBox}><Text style={[s.h, dir(rtl)]}>ثبت موفق</Text><Text style={[s.small, dir(rtl)]}>کد پیگیری</Text><Text style={[s.tracking, dir(false)]}>{submitted.trackingCode}</Text><Text style={[s.small, dir(rtl)]}>شناسه پرونده: {submitted.requestId}</Text>{typeof submitted.fee === 'number' ? <Text style={[s.small, dir(rtl)]}>هزینه: {submitted.fee.toLocaleString('fa-IR')}</Text> : null}</View> : null}
    </View> : null}
    {notice ? <Text style={[s.small, dir(rtl)]} accessibilityLiveRegion="polite">{notice}</Text> : null}
    <View style={[s.nav, rowDir(rtl)]}>
      {step > 0 ? <View style={{ flex: 1 }}><ACMSButton label="قبلی" variant="secondary" onPress={() => setStep((x) => Math.max(0, x - 1))} /></View> : null}
      {step < steps.length - 1 ? <View style={{ flex: 1 }}><ACMSButton label={step === 0 ? 'شروع تکمیل فرم' : 'بعدی'} onPress={next} disabled={step === 0 && fields.length === 0} /></View> : null}
      {isReview && reviewOk && !submitted ? <View style={{ flex: 1 }}><ACMSButton label='ثبت نهایی درخواست' onPress={() => void submit()} loading={submitting} disabled={submitting} /></View> : null}
    </View>
    {fields.length ? <View style={[s.nav, rowDir(rtl)]}>
      <View style={{ flex: 1 }}><ACMSButton label="ذخیره پیش‌نویس" variant="secondary" onPress={() => void draftOp('save')} /></View>
      <View style={{ flex: 1 }}><ACMSButton label="بازیابی" variant="secondary" onPress={() => void draftOp('load')} /></View>
    </View> : null}
  </View>;
}

export default function Services() {
  const { t, rtl } = useLang();
  const services = useServices();
  const [q, setQ] = useState('');
  const [audience, setAudience] = useState<'ALL' | 'AFGHAN' | 'NON_AFGHAN'>('ALL');
  const [selected, setSelected] = useState<ConsularService | null>(null);
  const list = useMemo(() => filterServices(services.data ?? [], q, audience) as ConsularService[], [services.data, q, audience]);
  return <Screen title={t('actionServices')} subtitle={selected ? undefined : 'فهرست خدمات از سامانه ACMS'} refreshing={services.status === 'refreshing'} onRefresh={() => void services.refresh()}>
    {selected ? <ServiceDetail service={selected} rtl={rtl} onBack={() => setSelected(null)} /> : <>
      <View style={[s.searchBox, rowDir(rtl)]}><Ionicons name="search-outline" size={18} color={color.inkMute} /><TextInput value={q} onChangeText={setQ} placeholder={t('searchServices')} accessibilityLabel={t('searchServices')} returnKeyType="search" style={[s.searchInput, dir(rtl)]} /></View>
      <View style={[s.chips, rowDir(rtl)]}>
        {([['ALL', 'همه'], ['AFGHAN', 'اتباع افغانستان'], ['NON_AFGHAN', 'اتباع خارجی']] as const).map(([k, label]) =>
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: audience === k }} onPress={() => setAudience(k)} style={[s.chip, audience === k && s.chipOn]}><Text style={[s.chipText, audience === k && { color: color.onBrand }]}>{label}</Text></Pressable>)}
      </View>
      {services.status === 'loading' ? <SkeletonList rows={4} /> : null}
      {services.status === 'error' && services.error ? <ErrorState error={services.error} onRetry={() => void services.reload()} retryLabel={t('retry')} /> : null}
      {services.status !== 'loading' && services.data && list.length === 0 ? <View style={s.card}><Text style={[s.h, dir(rtl)]}>خدمتی پیدا نشد</Text><Text style={[s.small, dir(rtl)]}>عبارت جستجو یا فیلتر را تغییر دهید.</Text></View> : null}
      {list.map((it) => <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={it.title} onPress={() => setSelected(it)} android_ripple={{ color: color.brandTint }} style={({ pressed }) => [s.item, pressed && { backgroundColor: color.surfaceAlt }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.itemTitle, dir(rtl)]} numberOfLines={2}>{it.title}</Text>
          {it.description ? <Text style={[s.small, dir(rtl)]} numberOfLines={2}>{it.description}</Text> : null}
          <Text style={[s.itemMeta, dir(rtl)]}>{typeof it.fee === 'number' ? `هزینه: ${it.fee.toLocaleString('fa-IR')}` : ''}{typeof it.fee === 'number' && it.estimatedDays ? ' · ' : ''}{it.estimatedDays ? `${it.estimatedDays.toLocaleString('fa-IR')} روز` : ''}</Text>
        </View>
        <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={color.inkMute} />
      </Pressable>)}
    </>}
  </Screen>;
}
const s = StyleSheet.create({
  searchBox: { alignItems: 'center', gap: 8, backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, paddingHorizontal: 14, minHeight: MIN_TOUCH }, searchInput: { flex: 1, ...type.body, color: color.ink, minHeight: MIN_TOUCH },
  chips: { gap: 8, flexWrap: 'wrap' }, chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, justifyContent: 'center' }, chipOn: { backgroundColor: color.brand, borderColor: color.brand }, chipText: { ...type.small, color: color.inkSoft, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, minHeight: MIN_TOUCH + 16 }, itemTitle: { ...type.heading, color: color.ink }, itemMeta: { ...type.caption, color: color.brand },
  card: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, gap: 12 }, title: { ...type.title, color: color.ink }, code: { ...type.caption, color: color.inkMute }, h: { ...type.heading, color: color.ink },
  body: { ...type.body, color: color.inkSoft }, small: { ...type.small, color: color.inkMute }, notice: { ...type.small, color: color.lapis },
  meta: { gap: 10 }, metaBox: { flex: 1, backgroundColor: color.surfaceAlt, borderRadius: radius.md, padding: 12, gap: 2 }, metaLabel: { ...type.caption, color: color.inkMute }, metaValue: { ...type.heading, color: color.ink },
  field: { gap: 6 }, label: { ...type.small, color: color.ink, fontWeight: '700' }, switchRow: { alignItems: 'center', gap: 12, minHeight: MIN_TOUCH },
  input: { minHeight: MIN_TOUCH, borderWidth: 1, borderColor: color.line, backgroundColor: color.surfaceAlt, borderRadius: radius.md, paddingHorizontal: 12, color: color.ink, ...type.body }, inputError: { borderColor: color.danger }, multiline: { minHeight: 100, textAlignVertical: 'top', paddingTop: 12 },
  options: { flexWrap: 'wrap', gap: 8 }, option: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, justifyContent: 'center' }, optionOn: { backgroundColor: color.brand, borderColor: color.brand }, optionText: { ...type.small, color: color.inkSoft },
  error: { ...type.small, color: color.danger }, nav: { gap: 10 }, reviewRow: { gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line, paddingVertical: 6 }, reviewVal: { ...type.small, color: color.ink, fontWeight: '700', maxWidth: '55%' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH }, backText: { ...type.heading, color: color.brand },
});
