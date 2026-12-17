import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAccount } from '../../src/lib/state/queries';
import { ACMSApiError, toApiError } from '../../src/lib/api/client';
import { updateMyProfile } from '../../src/lib/api/account';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import { ACMSButton } from '../../src/ui/ACMSButton';
import { Screen } from '../../src/ui/Screen';
import { color, radius, type, branding } from '../../src/ui/theme';
import { Emblem } from '../../src/components/branding';

type Form = {
  fullName: string; phone: string; fatherName: string; grandfatherName: string; placeOfBirth: string;
  secondaryPhone: string; dateOfBirth: string; gender: string; nationality: string;
  residenceCountry: string; residenceCity: string; address: string; addressProvince: string;
  addressDistrict: string; addressNeighborhood: string; addressStreet: string; addressAlley: string;
  addressHouseNumber: string; deliveryInstructions: string; deliveryAddress: string;
  deliveryRecipientName: string; deliveryRecipientPhone: string; postalCode: string;
  identityDocumentType: string; identityDocumentNumber: string;
};
type Field = { key: keyof Form; label: string; keyboardType?: 'default' | 'phone-pad' | 'numeric'; ltr?: boolean };

const emptyForm: Form = {
  fullName: '', phone: '', fatherName: '', grandfatherName: '', placeOfBirth: '',
  secondaryPhone: '', dateOfBirth: '', gender: '', nationality: '',
  residenceCountry: '', residenceCity: '', address: '', addressProvince: '',
  addressDistrict: '', addressNeighborhood: '', addressStreet: '', addressAlley: '',
  addressHouseNumber: '', deliveryInstructions: '', deliveryAddress: '',
  deliveryRecipientName: '', deliveryRecipientPhone: '', postalCode: '',
  identityDocumentType: '', identityDocumentNumber: '',
};

const copy = {
  dari: {
    title: 'ویرایش پروفایل', subtitle: 'اطلاعات از حساب مرکزی ACMS بارگذاری می‌شود.',
    save: 'ذخیره تغییرات', reload: 'بارگذاری دوباره اطلاعات سرور', saved: 'پروفایل ذخیره شد.',
    conflict: 'پروفایل در سرور تغییر کرده است. اطلاعات تازه را بارگذاری و دوباره ویرایش کنید.',
    noVersion: 'نسخهٔ پروفایل در دسترس نیست؛ اطلاعات را دوباره بارگذاری کنید.',
    loadError: 'اطلاعات پروفایل بارگذاری نشد.', fullName: 'نام و نام خانوادگی',
    phone: 'شماره تماس', fatherName: 'نام پدر', dateOfBirth: 'تاریخ تولد (YYYY-MM-DD)',
    gender: 'جنسیت', nationality: 'تابعیت', residenceCountry: 'کشور محل اقامت',
    residenceCity: 'شهر محل اقامت', address: 'نشانی', postalCode: 'کد پستی',
    identityDocumentType: 'نوع مدرک هویتی', identityDocumentNumber: 'شماره مدرک هویتی',
    grandfatherName: 'نام پدرکلان', placeOfBirth: 'محل تولد', secondaryPhone: 'شماره تماس دوم',
    addressProvince: 'استان', addressDistrict: 'ناحیه / ولسوالی', addressNeighborhood: 'محله',
    addressStreet: 'خیابان', addressAlley: 'کوچه', addressHouseNumber: 'شماره خانه / ساختمان',
    deliveryInstructions: 'دستورالعمل تحویل', deliveryAddress: 'نشانی تحویل (در صورت تفاوت)',
    deliveryRecipientName: 'نام دریافت‌کنندهٔ تحویل', deliveryRecipientPhone: 'تلفن دریافت‌کنندهٔ تحویل',
  },
  pashto: {
    title: 'د پېژندپاڼې سمون', subtitle: 'د اندروید بیا لوډېږږي.',
    save: 'بدلونونه خوندي کړئ', reload: 'د سرور معلومات بیا لوډ کړئ', saved: 'پېژندپاڼه خوندي شوه.',
    conflict: 'په سرور کې پېژندپاڼه بدله شوې ده. تازه معلومات لوډ او بیا یې سم کړئ.',
    noVersion: 'د پېژندپاڼې نسخه نشته؛ معلومات بیا لوډ کړئ.',
    loadError: 'د پېژندپاڼې معلومات لوډ نه شول.', fullName: 'بشپړ نوم',
    phone: 'د اړیکې شمېره', fatherName: 'د پلار نوم', dateOfBirth: 'د زېږون نېټه (YYYY-MM-DD)',
    gender: 'جنسیت', nationality: 'تابعیت', residenceCountry: 'د استوګنې هېواد',
    residenceCity: 'د استوګنې ښار', address: 'پته', postalCode: 'پوستي کوډ',
    identityDocumentType: 'د هويتي سند ډول', identityDocumentNumber: 'د هويتي سند شمېره',
    grandfatherName: 'د نیکه نوم', placeOfBirth: 'د زېږون ځای', secondaryPhone: 'دوهمه اړیکه شمېره',
    addressProvince: 'ولایت', addressDistrict: 'ناحیه / ولسوالي', addressNeighborhood: 'محله',
    addressStreet: 'سړک', addressAlley: 'کوڅه', addressHouseNumber: 'د کور / ودانۍ شمېره',
    deliveryInstructions: 'د رسولو لارښوونې', deliveryAddress: 'د رسولو پته (که توپیر ولري)',
    deliveryRecipientName: 'د ترلاسه کوونکي نوم', deliveryRecipientPhone: 'د ترلاسه کوونکي اړیکه',
  },
  en: {
    title: 'Edit profile', subtitle: 'Details load from the central ACMS account.',
    save: 'Save changes', reload: 'Reload server profile', saved: 'Profile saved.',
    conflict: 'The server profile changed. Reload the latest data before editing again.',
    noVersion: 'Profile version is unavailable; reload the account data.',
    loadError: 'Profile data could not be loaded.', fullName: 'Full name',
    phone: 'Phone number', fatherName: "Father's name", dateOfBirth: 'Date of birth (YYYY-MM-DD)',
    gender: 'Gender', nationality: 'Nationality', residenceCountry: 'Country of residence',
    residenceCity: 'City of residence', address: 'Address', postalCode: 'Postal code',
    identityDocumentType: 'Identity document type', identityDocumentNumber: 'Identity document number',
    grandfatherName: "Grandfather's name", placeOfBirth: 'Place of birth', secondaryPhone: 'Secondary phone',
    addressProvince: 'Province', addressDistrict: 'District / Woleswali', addressNeighborhood: 'Neighborhood',
    addressStreet: 'Street', addressAlley: 'Alley', addressHouseNumber: 'House / building number',
    deliveryInstructions: 'Delivery instructions', deliveryAddress: 'Delivery address (if different)',
    deliveryRecipientName: 'Delivery recipient name', deliveryRecipientPhone: 'Delivery recipient phone',
  },
} as const;

type CopyKey = keyof typeof copy.en;
const fields: (Omit<Field, 'label'> & { label: CopyKey })[] = [
  { key: 'fullName', label: 'fullName' }, { key: 'phone', label: 'phone', keyboardType: 'phone-pad', ltr: true },
  { key: 'fatherName', label: 'fatherName' }, { key: 'dateOfBirth', label: 'dateOfBirth', ltr: true },
  { key: 'gender', label: 'gender' }, { key: 'nationality', label: 'nationality' },
  { key: 'residenceCountry', label: 'residenceCountry' }, { key: 'residenceCity', label: 'residenceCity' },
  { key: 'address', label: 'address' }, { key: 'postalCode', label: 'postalCode', keyboardType: 'numeric', ltr: true },
  { key: 'identityDocumentType', label: 'identityDocumentType' },
  { key: 'identityDocumentNumber', label: 'identityDocumentNumber', ltr: true },
  { key: 'grandfatherName', label: 'grandfatherName' }, { key: 'placeOfBirth', label: 'placeOfBirth' },
  { key: 'secondaryPhone', label: 'secondaryPhone', keyboardType: 'phone-pad', ltr: true },
  { key: 'addressProvince', label: 'addressProvince' }, { key: 'addressDistrict', label: 'addressDistrict' },
  { key: 'addressNeighborhood', label: 'addressNeighborhood' }, { key: 'addressStreet', label: 'addressStreet' },
  { key: 'addressAlley', label: 'addressAlley' }, { key: 'addressHouseNumber', label: 'addressHouseNumber' },
  { key: 'deliveryAddress', label: 'deliveryAddress' }, { key: 'deliveryInstructions', label: 'deliveryInstructions' },
  { key: 'deliveryRecipientName', label: 'deliveryRecipientName' },
  { key: 'deliveryRecipientPhone', label: 'deliveryRecipientPhone', keyboardType: 'phone-pad', ltr: true },
];

export default function ProfileEditScreen() {
  const account = useAccount();
  const { lang, rtl } = useLang();
  const text = copy[lang];
  const [form, setForm] = useState<Form>(emptyForm);
  const [editVersion, setEditVersion] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (dirty || !account.data) return;
    setForm({ ...emptyForm, fullName: account.data.user?.fullName || '', phone: account.data.user?.phone || '', ...(account.data.profile || {}) });
    setEditVersion(account.data.profileVersion || null);
  }, [account.data, dirty]);

  const reload = async () => { setConflict(false); setDirty(false); setMessage(''); await account.reload(); };
  const save = async () => {
    const profileVersion = editVersion;
    if (busy || !profileVersion) { setFailed(true); setMessage(text.noVersion); return; }
    setBusy(true); setMessage(''); setFailed(false);
    try { await updateMyProfile({ ...form, expectedUpdatedAt: profileVersion }); setDirty(false); setMessage(text.saved); await account.reload(); }
    catch (error) { if (error instanceof ACMSApiError && error.status === 409) { setConflict(true); setFailed(true); setMessage(text.conflict); await account.reload(); } else { setFailed(true); setMessage(toApiError(error).message || text.loadError); } }
    finally { setBusy(false); }
  };

  return <Screen title={text.title} subtitle={text.subtitle} refreshing={account.status === 'refreshing'} onRefresh={() => void account.refresh()}>
    <View style={styles.profileEditHeader}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /></View>
    {account.status === 'loading' && !account.data ? <ActivityIndicator color={color.brand} /> : null}
    {account.status === 'error' && !account.data ? <Text style={styles.error}>{account.error?.message || text.loadError}</Text> : null}
    {account.data ? <>
      {fields.map((field) => <View key={field.key}>
        <Text style={[styles.label, { textAlign: rtl && !field.ltr ? 'right' : 'left' }]}>{text[field.label]}</Text>
        <TextInput accessibilityLabel={text[field.label]} value={form[field.key] || ''} onChangeText={(value) => { setDirty(true); setConflict(false); setForm(current => ({ ...current, [field.key]: value })); }} keyboardType={field.keyboardType || 'default'} autoCapitalize={field.key === 'gender' || field.key === 'identityDocumentType' ? 'characters' : 'sentences'} autoCorrect={false} textAlign={rtl && !field.ltr ? 'right' : 'left'} multiline={field.key === 'address' || field.key === 'deliveryAddress' || field.key === 'deliveryInstructions'} style={[styles.input, (field.key === 'address' || field.key === 'deliveryAddress' || field.key === 'deliveryInstructions') && styles.multiline, failed && styles.errorInput]} />
      </View>)}
      {message ? <Text accessibilityRole="alert" style={failed ? styles.error : styles.success}>{message}</Text> : null}
      {conflict ? <ACMSButton label={text.reload} onPress={() => void reload()} variant="secondary" /> : null}
      <ACMSButton label={text.save} onPress={() => void save()} loading={busy} disabled={!dirty || conflict || account.status === 'error'} />
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({ label: { ...type.small, color: color.ink, fontWeight: '700', marginTop: 6 }, input: { minHeight: 48, backgroundColor: color.surface, borderColor: color.line, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, color: color.ink, fontSize: 15 }, multiline: { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 }, errorInput: { borderColor: color.danger }, error: { ...type.small, color: color.danger }, success: { ...type.small, color: color.brand }, profileEditHeader: { alignItems: 'center', marginTop: 8 } });
