import { DOC_LABEL_FA, hasOnlineForm, slotsFor } from './service-docs-core.ts';

/** قرارداد مشترک کارت خدمات، فرم ثبت درخواست و جدول تعرفه. */
export function serviceDocumentPresentation(serviceCode: string) {
  const slots = slotsFor(serviceCode, {});
  const uploadSlots = slots.filter(slot =>
    slot.category !== 'PAYMENT_RECEIPT' &&
    !(slot.category === 'SIGNED_FORM' && hasOnlineForm(serviceCode))
  );
  const requiredDocuments = uploadSlots
    .filter(slot => slot.required)
    .map(slot => ({
      category: slot.category,
      label: slot.label || DOC_LABEL_FA[slot.category] || slot.category,
    }));
  const conditionalDocuments = uploadSlots
    .filter(slot => !!slot.requiredWhen)
    .map(slot => ({
      category: slot.category,
      label: slot.label || DOC_LABEL_FA[slot.category] || slot.category,
      when: slot.requiredWhen,
    }));
  return {
    requiredDocuments,
    conditionalDocuments,
    requirementsText: requiredDocuments.map(item => item.label).join('، '),
    onlineFormAvailable: hasOnlineForm(serviceCode),
  };
}
