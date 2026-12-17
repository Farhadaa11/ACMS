import React, { useState } from 'react';
import { View, Text, Image, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Screen } from '../src/ui/Screen';
import { ACMSCard } from '../src/ui/ACMSCard';
import { ACMSButton } from '../src/ui/ACMSButton';
import { color, radius, type, MIN_TOUCH, branding } from '../src/ui/theme';
import { Emblem } from '../src/components/branding';
import { DOCUMENT_KINDS, documentQualityHints, validateDocumentUploadMetadata } from '../src/lib/api/documentUploadPolicy.mjs';
import { uploadDocument, type UploadDocumentInput } from '../src/lib/api/documents';
import { ACMSApiError } from '../src/lib/api/client';
import { queryCache, invalidateAfterApplicationChange } from '../src/lib/state/cache';

type Kind = UploadDocumentInput['category'];
const KINDS = Object.keys(DOCUMENT_KINDS) as Kind[];
const hintText: Record<string, string> = { LOW_RESOLUTION: 'وضوح عکس کم است؛ با نور بهتر و نزدیک‌تر دوباره بگیرید.', UNEXPECTED_ASPECT_RATIO: 'ابعاد عکس با این نوع مدرک نمی‌خواند؛ نوع مدرک یا برش عکس را بررسی کنید.', DIMENSIONS_UNKNOWN: 'ابعاد عکس خوانده نشد.' };
const errorText = (e: unknown): string => {
  if (e instanceof ACMSApiError) {
    if (e.payload.code === 'DOCUMENT_KIND_MISMATCH') return e.info.message || 'سرور تشخیص داد این عکس از نوع انتخاب‌شده نیست.';
    if (e.payload.code === 'IMAGE_QUALITY_FAILED') return 'کیفیت تصویر مناسب نیست؛ مدرک را صاف، کامل و با نور کافی و بدون تاری دوباره بگیرید.';
    if (e.payload.code === 'DOCUMENT_RECOGNITION_UNAVAILABLE') return 'بررسی خودکار مدرک موقتاً در دسترس نیست؛ کمی بعد دوباره تلاش کنید.';
    return e.info.message;
  }
  const m = e instanceof Error ? e.message : '';
  if (m === 'UPLOAD_SIZE_INVALID') return 'حجم عکس باید کمتر از ۵ مگابایت باشد.';
  if (m === 'UPLOAD_MIME_NOT_ALLOWED' || m === 'UPLOAD_EXTENSION_MISMATCH' || m === 'UPLOAD_CONTENT_MISMATCH') return 'فقط عکس JPEG یا PNG پذیرفته می‌شود.';
  return m && !m.startsWith('UPLOAD_') ? m : 'بارگذاری انجام نشد.';
};
export default function UploadDocument() {
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  const router = useRouter();
  const [kind, setKind] = useState<Kind | null>(null);
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pick = async (camera: boolean) => {
    setMsg(null);
    if (camera) { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) { setMsg({ ok: false, text: 'اجازه‌ی دوربین داده نشد.' }); return; } }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsEditing: false, exif: false };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets[0]) setAsset(r.assets[0]);
  };
  const hints = kind && asset ? documentQualityHints(kind, asset.width, asset.height) : [];
  const submit = async () => {
    if (!kind || !asset || !requestId) return;
    setBusy(true); setMsg(null);
    try {
      const mime = (asset.mimeType || '').toLowerCase();
      const name = asset.fileName || `scan-${Date.now()}.${mime === 'image/png' ? 'png' : 'jpg'}`;
      const file = { uri: asset.uri, name, size: asset.fileSize ?? 0, type: mime };
      validateDocumentUploadMetadata(file);
      const result = await uploadDocument({ requestId: String(requestId), category: kind, file });
      setMsg({ ok: true, text: result.verification?.state === 'NEEDS_REVIEW' ? 'مدرک ارسال شد؛ برای بررسی دستی کارمند ارجاع داده شد.' : 'مدرک ارسال شد و در انتظار بررسی است.' }); setAsset(null);
      queryCache.invalidate('docs:'); invalidateAfterApplicationChange(); // refresh checklist, lists and dashboard
    } catch (e) { setMsg({ ok: false, text: errorText(e) }); } finally { setBusy(false); }
  };
  if (!requestId) return <Screen title="بارگذاری مدرک"><ACMSCard title="پرونده انتخاب نشده"><Text style={s.body}>ابتدا از «پرونده‌ها» یک پرونده را باز کنید.</Text><ACMSButton label="بازگشت" onPress={() => router.back()} variant="secondary" /></ACMSCard></Screen>;
  return <Screen title="بارگذاری مدرک" subtitle="فقط عکس (JPEG یا PNG) از مدارک مجاز، حداکثر ۵ مگابایت">
  <View style={s.uploadHeader}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /></View>
    <ACMSCard title="نوع مدرک">
      {KINDS.map(k => <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={[s.opt, kind === k && s.optOn]}>
        <View style={[s.dot, kind === k && s.dotOn]} /><Text style={[s.optText, kind === k && s.optTextOn]}>{DOCUMENT_KINDS[k].label}</Text></Pressable>)}
    </ACMSCard>
    <ACMSCard title="عکس مدرک">
      <Text style={s.body}>مدرک را روی سطح صاف و با نور کافی بگیرید؛ هر چهار گوشه و همه‌ی متن‌ها دیده شود.</Text>
      {asset ? <Image source={{ uri: asset.uri }} style={s.preview} resizeMode="contain" accessibilityLabel="پیش‌نمایش عکس مدرک" /> : null}
      <View style={s.row}><View style={s.flex}><ACMSButton label="دوربین" variant="secondary" onPress={() => void pick(true)} /></View><View style={s.flex}><ACMSButton label="گالری" variant="secondary" onPress={() => void pick(false)} /></View></View>
      {hints.map(h => <Text key={h} style={s.hint}>{hintText[h]}</Text>)}
    </ACMSCard>
    {msg ? <Text accessibilityLiveRegion="polite" style={[s.msg, { color: msg.ok ? color.brand : color.danger }]}>{msg.text}</Text> : null}
    <ACMSButton label="ارسال مدرک" onPress={() => void submit()} loading={busy} disabled={!kind || !asset} />
    <Text style={s.note}>نوع و اصالت مدرک در سرور دوباره بررسی می‌شود؛ هر فایلی غیر از مدارک مجاز رد می‌شود.</Text>
  </Screen>;
}
const s = StyleSheet.create({
  body: { ...type.small, color: color.inkSoft, marginVertical: 8 }, row: { flexDirection: 'row', gap: 10, marginTop: 8 }, flex: { flex: 1 },
  opt: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, paddingHorizontal: 12, marginTop: 8, borderWidth: 1, borderColor: color.line },
  optOn: { borderColor: color.brand, backgroundColor: color.brandTint }, dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: color.inkMute }, dotOn: { borderColor: color.brand, backgroundColor: color.brand },
  optText: { ...type.small, color: color.ink, flex: 1 }, optTextOn: { fontWeight: '700', color: color.brandDeep },
  preview: { width: '100%', height: 200, marginVertical: 8, borderRadius: radius.md, backgroundColor: color.bg }, hint: { ...type.small, color: color.warn, backgroundColor: color.warnTint, borderRadius: radius.sm, padding: 10, marginTop: 8 },
  msg: { ...type.small, fontWeight: '700' }, note: { ...type.small, color: color.inkMute }, uploadHeader: { alignItems: 'center', marginTop: 8 },
});
