// A photo-use fee is charged only for a valid photo explicitly selected on this request.
import { formDefFor as officialFormFor } from './registry';
import { evaluateOfficial, type DocLite } from './state-core';

export function selectedPhotoChargeCount(input: {
  serviceCode: string;
  requestId: string;
  applicantName: string;
  formDataJson: string | null | undefined;
  docs: DocLite[];
}): number {
  const form = officialFormFor(input.serviceCode);
  if (!form || form.photo === 'NONE') return 0;
  return evaluateOfficial(input).photoOk ? 1 : 0;
}
