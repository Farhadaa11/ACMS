import { apiRequest } from './client';

/** DTO for the verified citizen account GET /api/account response. */
export type AccountUser = { username?: string; fullName?: string | null; phone?: string | null };
export type AccountProfile = {
  fatherName?: string; grandfatherName?: string; placeOfBirth?: string; secondaryPhone?: string;
  dateOfBirth?: string; gender?: string; nationality?: string;
  residenceCountry?: string; residenceCity?: string; address?: string; postalCode?: string;
  addressProvince?: string; addressDistrict?: string; addressNeighborhood?: string; addressStreet?: string;
  addressAlley?: string; addressHouseNumber?: string; deliveryInstructions?: string; deliveryAddress?: string;
  deliveryRecipientName?: string; deliveryRecipientPhone?: string;
  identityDocumentType?: string; identityDocumentNumber?: string; householdType?: string | null;
  registrationIdentityCheckStatus?: string | null; registrationIdentityCheckAt?: string | null;
} | null;
export type AccountMessage = { id: string; requestId?: string | null; body: string; createdAt: string };
export type AccountSnapshot = {
  user: AccountUser | null;
  profile: AccountProfile;
  profileVersion?: string | null;
  messages: AccountMessage[];
  hasFace?: boolean;
  requests?: unknown[];
  payments?: unknown[];
  familyMembers?: unknown[];
};

/** Read account details; backend scopes this route to the authenticated CITIZEN. */
export function getMyAccount(): Promise<AccountSnapshot> {
  return apiRequest<AccountSnapshot>('/api/account');
}

/** Update citizen profile. Server-side validation and citizenship immutability remain authoritative. */
export type ProfileUpdate = {
  fullName: string; phone: string; fatherName: string; dateOfBirth: string; gender: string;
  nationality: string; residenceCountry: string; residenceCity: string; address: string;
  postalCode: string; identityDocumentType: string; identityDocumentNumber: string; expectedUpdatedAt: string;
  grandfatherName?: string; placeOfBirth?: string; secondaryPhone?: string;
  addressProvince?: string; addressDistrict?: string; addressNeighborhood?: string; addressStreet?: string;
  addressAlley?: string; addressHouseNumber?: string; deliveryInstructions?: string; deliveryAddress?: string;
  deliveryRecipientName?: string; deliveryRecipientPhone?: string;
};
export function updateMyProfile(input: ProfileUpdate): Promise<{ ok: true; profileVersion: string }> {
  return apiRequest<{ ok: true; profileVersion: string }>('/api/account', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}
/** Messages are included in the account response; this project has no separate verified notifications API route. */
export async function getMyMessages(): Promise<AccountMessage[]> {
  const account = await getMyAccount();
  return Array.isArray(account.messages) ? account.messages : [];
}

export type PhoneVerificationStart = { challengeId: string; maskedPhone?: string; alreadyVerified?: boolean };
export type PhoneVerificationVerify = { ok: boolean };

export async function startPhoneVerification(): Promise<PhoneVerificationStart> {
  return apiRequest<PhoneVerificationStart>('/api/auth/phone-verification/start', { method: 'POST' });
}

export async function verifyPhoneCode(challengeId: string, code: string): Promise<PhoneVerificationVerify> {
  return apiRequest<PhoneVerificationVerify>('/api/auth/phone-verification/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId, code }),
  });
}

export type PasswordRecoveryStart = { challengeId: string };
export type PasswordRecoveryVerify = { resetToken: string };
export type PasswordRecoveryReset = { ok: true };

export async function startPasswordRecovery(identifier: string, channel: 'EMAIL' | 'SMS'): Promise<PasswordRecoveryStart> {
  return apiRequest<PasswordRecoveryStart>('/api/auth/password-recovery/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, channel }),
  });
}

export async function verifyPasswordRecoveryCode(challengeId: string, code: string): Promise<PasswordRecoveryVerify> {
  return apiRequest<PasswordRecoveryVerify>('/api/auth/password-recovery/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId, code }),
  });
}

export async function resetPassword(resetToken: string, password: string, confirmPassword: string): Promise<PasswordRecoveryReset> {
  return apiRequest<PasswordRecoveryReset>('/api/auth/password-recovery/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resetToken, password, confirmPassword }),
  });
}
