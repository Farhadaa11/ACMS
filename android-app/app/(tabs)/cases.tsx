import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Pressable } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../src/ui/Screen';
import { ACMSButton } from '../../src/ui/ACMSButton';
import { ApplicationRow } from '../../src/ui/ApplicationRow';
import { StatusBadge } from '../../src/ui/StatusBadge';
import { ErrorState } from '../../src/ui/ErrorState';
import { SkeletonList } from '../../src/ui/Skeleton';
import { color, radius, type, dir, MIN_TOUCH, branding } from '../../src/ui/theme';
import { Emblem } from '../../src/components/branding';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import type { Language } from '../../src/lib/i18n/translations';
import { useMyApplications } from '../../src/lib/state/queries';
import { useResource } from '../../src/lib/state/useResource';
import { fetchCaseProgress } from '../../src/lib/api/cases';
import { fetchDocuments } from '../../src/lib/api/documents';
import { statusTone, paymentTone, type ApplicationItem } from '../../src/lib/api/applicationsContract.mjs';

const DOC_STATE_FA: Record<string, string> = { uploaded: 'بارگذاری شد', under_review: 'در حال بررسی', approved: 'تأیید شده', rejected: 'ردشده', missing: 'ارسال نشده' };
const DOC_TONE: Record<string, 'success' | 'danger' | 'warning' | 'info' | 'neutral'> = { approved: 'success', rejected: 'danger', missing: 'warning', under_review: 'info', uploaded: 'info' };
const EVENT_LABELS: Record<Language, Record<string, string>> = {
  dari: { SUBMITTED: 'ثبت درخواست', DOCUMENTS_RECEIVED: 'مدارک دریافت شد', UNDER_REVIEW: 'در حال بررسی', NEEDS_CORRECTION: 'نقص مدارک', DOCUMENTS_COMPLETED: 'مدارک تکمیل شد', EXPERT_APPROVED: 'تأیید کارشناس', MANAGER_APPROVED: 'تأیید مدیر', IN_PROGRESS: 'در حال انجام', ARCHIVED: 'بایگانی‌شده', ISSUED: 'صادر شد', READY_FOR_PICKUP: 'آماده تحویل', COMPLETED: 'تکمیل‌شده', REJECTED: 'ردشده' },
  pashto: { SUBMITTED: 'غوښتنلیک ثبت شو', DOCUMENTS_RECEIVED: 'اسناد ترلاسه شول', UNDER_REVIEW: 'تر ارزونې لاندې', NEEDS_CORRECTION: 'د اسنادو نیمګړتیا', DOCUMENTS_COMPLETED: 'اسناد بشپړ شول', EXPERT_APPROVED: 'د کارپوه تایید', MANAGER_APPROVED: 'د مدیر تایید', IN_PROGRESS: 'تر کار لاندې', ARCHIVED: 'ارشیف شو', ISSUED: 'صادر شو', READY_FOR_PICKUP: 'سپارلو ته چمتو', COMPLETED: 'بشپړ شو', REJECTED: 'رد شو' },
  en: { SUBMITTED: 'Application submitted', DOCUMENTS_RECEIVED: 'Documents received', UNDER_REVIEW: 'Under review', NEEDS_CORRECTION: 'Corrections required', DOCUMENTS_COMPLETED: 'Documents complete', EXPERT_APPROVED: 'Expert approved', MANAGER_APPROVED: 'Manager approved', IN_PROGRESS: 'In progress', ARCHIVED: 'Archived', ISSUED: 'Issued', READY_FOR_PICKUP: 'Ready for pickup', COMPLETED: 'Completed', REJECTED: 'Rejected' },
};

function Detail({ item, rtl, lang, onBack }: { item: ApplicationItem; rtl: boolean; lang: Language; onBack: () => void }) {
  const router = useRouter();
  const { t } = useLang();
  const progress = useResource(`case:${item.id}`, () => fetchCaseProgress(item.id));
  const docs = useResource(`docs:${item.id}`, () => fetchDocuments(item.id));
  const [copyNotice, setCopyNotice] = useState('');
  const copyTrackingCode = async () => {
    try { await Clipboard.setStringAsync(item.trackingCode); setCopyNotice(t('trackingCopied')); }
    catch { setCopyNotice(t('trackingCopyFailed')); }
  };
  const locale = lang === 'en' ? 'en-US' : lang === 'pashto' ? 'ps-AF' : 'fa-IR';
  return <View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" onPress={onBack} style={s.back} hitSlop={8}><Ionicons name={rtl ? 'arrow-forward' : 'arrow-back'} size={20} color={color.brand} /><Text style={s.backText}>بازگشت به فهرست</Text></Pressable>
    <View style={s.caseHeader}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /><Text style={s.caseHeaderTitle}>{item.trackingCode}</Text></View>
    <ApplicationRow item={item} rtl={rtl} />
    <View style={s.card}>
      <View style={[s.trackingRow, rtl ? { flexDirection: 'row-reverse' } : { flexDirection: 'row' }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.small, dir(rtl)]}>{t('trackingCode')}</Text>
          <Text style={[s.trackingCode, dir(false)]}>{item.trackingCode}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('copyTrackingCode')} onPress={() => void copyTrackingCode()} style={s.copyButton}>
          <Ionicons name="copy-outline" size={18} color={color.brand} />
          <Text style={s.copyText}>{t('copyTrackingCode')}</Text>
        </Pressable>
      </View>
      {copyNotice ? <Text style={[s.small, dir(rtl)]} accessibilityLiveRegion="polite">{copyNotice}</Text> : null}
      <Text style={[s.h, dir(rtl)]}>{t('timeline')}</Text>
      {progress.status === 'loading' ? <SkeletonList rows={2} /> : null}
      {progress.status === 'error' && progress.error ? <ErrorState error={progress.error} onRetry={() => void progress.reload()} /> : null}
      {progress.data?.events?.length ? <View style={{ gap: 0 }}>
        {progress.data.events.map((event, index) => <View key={`${event.status}-${event.createdAt}-${index}`} style={[s.timelineRow, rtl ? { flexDirection: 'row-reverse' } : { flexDirection: 'row' }]}>
          <View style={s.timelineRail}>
            <View style={[s.timelineDot, index === progress.data!.events!.length - 1 && s.timelineDotCurrent]} />
            {index < progress.data!.events!.length - 1 ? <View style={s.timelineLine} /> : null}
          </View>
          <View style={s.timelineContent}>
            <Text style={[s.timelineLabel, dir(rtl)]}>{EVENT_LABELS[lang][event.status] ?? event.status}</Text>
            <Text style={[s.small, dir(rtl)]}>{new Date(event.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</Text>
          </View>
        </View>)}
      </View> : progress.data ? <Text style={[s.body, dir(rtl)]}>{t('noTimeline')}</Text> : null}
    </View>
    <View style={s.card}>
      <Text style={[s.h, dir(rtl)]}>پیشرفت پرونده</Text>
      {progress.status === 'loading' ? <SkeletonList rows={1} /> : null}
      {progress.status === 'error' && progress.error ? <ErrorState error={progress.error} onRetry={() => void progress.reload()} /> : null}
      {progress.data ? <View style={{ gap: 8 }}>
        <Text style={[s.body, dir(rtl)]}>{progress.data.canProceedToPayment ? 'امکان پرداخت فعال است.' : 'پرداخت در حال حاضر قابل انجام نیست.'}</Text>
        {progress.data.missingDocs?.length ? progress.data.missingDocs.map((d, i) => <Text key={`${d.category}-${i}`} style={[s.body, dir(rtl)]}>• {d.label}</Text>) : <Text style={[s.body, dir(rtl)]}>مدرک ناقص گزارش نشده است.</Text>}
      </View> : null}
    </View>
    <View style={s.card}>
      <Text style={[s.h, dir(rtl)]}>مدارک</Text>
      {docs.status === 'loading' ? <SkeletonList rows={1} /> : null}
      {docs.status === 'error' && docs.error ? <ErrorState error={docs.error} onRetry={() => void docs.reload()} /> : null}
      {docs.data ? <View style={{ gap: 10 }}>
        {docs.data.checklist.map((c, i) => <View key={`${c.code}-${i}`} style={s.docRow}><Text style={[s.body, { flex: 1 }, dir(rtl)]}>{c.code}{c.required ? ' (ضروری)' : ' (اختیاری)'}</Text><StatusBadge label={DOC_STATE_FA[c.status] ?? c.status} toneName={DOC_TONE[c.status] ?? 'neutral'} /></View>)}
        {docs.data.docs.map((d) => <View key={d.id} style={{ gap: 4 }}><Text style={[s.small, dir(rtl)]}>{d.originalName} · نسخه {d.version.toLocaleString('fa-IR')} · {DOC_STATE_FA[d.status] ?? d.status}</Text>{d.reviewNote ? <Text style={[s.reviewNote, dir(rtl)]}>توضیح کارمند: {d.reviewNote}</Text> : null}</View>)}
      </View> : null}
      <ACMSButton label="بارگذاری مدرک" variant="secondary" onPress={() => router.push({ pathname: '/upload-document', params: { requestId: item.id } } as never)} />
    </View>
  </View>;
}

export default function Cases() {
  const { rtl, t, lang } = useLang();
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [selected, setSelected] = useState<ApplicationItem | null>(null);
  const list = useMyApplications(1, submitted, 20);
  useEffect(() => { if (typeof params.q === 'string' && params.q) { setQuery(params.q); setSubmitted(params.q.toUpperCase()); } }, [params.q]);
  useEffect(() => { if (typeof params.q === 'string' && params.q && list.data) { const hit = list.data.items.find((i) => i.trackingCode === params.q); if (hit) setSelected(hit); } }, [params.q, list.data]);
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const shown = useMemo(() => items, [items]);
  return <Screen title={t('myApplications')} subtitle={selected ? undefined : `${t('trackingCode')}`} refreshing={list.status === 'refreshing'} onRefresh={() => void list.refresh()}>
    {selected ? <Detail item={selected} rtl={rtl} lang={lang} onBack={() => setSelected(null)} /> : <>
      <View style={s.searchRow}>
        <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => setSubmitted(query.trim().toUpperCase())} returnKeyType="search" autoCapitalize="characters" autoCorrect={false} maxLength={40}
          placeholder={t('trackingCode')} accessibilityLabel={t('trackingCode')} style={[s.input, dir(rtl)]} />
        <ACMSButton label="جستجو" onPress={() => setSubmitted(query.trim().toUpperCase())} />
      </View>
      {list.status === 'loading' ? <SkeletonList rows={3} /> : null}
      {list.status === 'error' && list.error ? <ErrorState error={list.error} onRetry={() => void list.reload()} retryLabel={t('retry')} /> : null}
      {list.status === 'empty' ? <View style={s.card}><Text style={[s.h, dir(rtl)]}>{submitted ? 'موردی با این کد پیدا نشد' : t('noApplications')}</Text><Text style={[s.small, dir(rtl)]}>{submitted ? 'کد پیگیری را بررسی کنید.' : t('noApplicationsHint')}</Text></View> : null}
      {shown.length ? <Text style={[s.small, dir(rtl)]}>{total.toLocaleString('fa-IR')} درخواست</Text> : null}
      {shown.map((it) => <ApplicationRow key={it.id} item={it} rtl={rtl} onPress={() => setSelected(it)} />)}
      {list.data && list.data.dropped > 0 ? <Text style={[s.small, dir(rtl)]}>{list.data.dropped.toLocaleString('fa-IR')} مورد با ساختار نامعتبر نمایش داده نشد.</Text> : null}
    </>}
  </Screen>;
}
const s = StyleSheet.create({
  searchRow: { gap: 10 }, input: { minHeight: MIN_TOUCH, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, borderRadius: radius.md, paddingHorizontal: 14, color: color.ink, ...type.body },
  card: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, gap: 10 }, h: { ...type.heading, color: color.ink },
  body: { ...type.small, color: color.inkSoft }, small: { ...type.small, color: color.inkMute }, reviewNote: { ...type.small, color: color.warn, backgroundColor: color.warnTint, borderRadius: radius.sm, padding: 8 }, docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  trackingRow: { alignItems: 'center', gap: 12 }, trackingCode: { ...type.heading, color: color.brand, fontVariant: ['tabular-nums'] },
  copyButton: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, borderRadius: radius.md, backgroundColor: color.brandTint }, copyText: { ...type.caption, color: color.brand },
  timelineRow: { minHeight: 54, gap: 12 }, timelineRail: { width: 18, alignItems: 'center' }, timelineDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: color.inkMute }, timelineDotCurrent: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.brand }, timelineLine: { width: 2, flex: 1, backgroundColor: color.line, marginTop: 2 }, timelineContent: { flex: 1, gap: 2, paddingBottom: 10 }, timelineLabel: { ...type.small, color: color.ink, fontWeight: '700' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH }, backText: { ...type.heading, color: color.brand },
  caseHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }, caseHeaderTitle: { ...type.title, color: color.ink },
});
