import { apiRequest } from './client';

/** DTO for the verified citizen account GET /api/account response. */
export type AccountUser = { username?: string; fullName?: string | null; phone?: string | null };
export type AccountProfile = {
  fatherName?: string; dateOfBirth?: string; gender?: string; nationality?: string;
  residenceCountry?: string; residenceCity?: string; address?: string; postalCode?: string;
  identityDocumentType?: string; identityDocumentNumber?: string; householdType?: string | null;
} | null;
export type AccountMessage = { id: string; requestId?: string | null; body: string; createdAt: string };
export type AccountSnapshot = {
  user: AccountUser | null;
  profile: AccountProfile;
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
  postalCode: string; identityDocumentType: string; identityDocumentNumber: string;
};
export function updateMyProfile(input: ProfileUpdate): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>('/api/account', {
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
