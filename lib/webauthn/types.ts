export type WebAuthnCredentialRecord = {
  id: string;
  userId: string;
  credentialID: string;
  publicKey: string;
  counter: number;
  transports: string | null;
  revokedAt: Date | null;
};
