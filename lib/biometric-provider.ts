export type BiometricVerdict = 'pending_provider' | 'passed' | 'failed' | 'needs_review';

export interface BiometricProvider {
  startChallenge(challengeId: string, purpose: 'enrollment' | 'request'): Promise<{ nonce: string }>;
  submitFace(challengeId: string, media: Uint8Array): Promise<BiometricVerdict>;
  submitPhrase(challengeId: string, media: Uint8Array, expectedPhrase: string): Promise<BiometricVerdict>;
  getVerdict(challengeId: string): Promise<BiometricVerdict>;
}

export class PendingBiometricProvider implements BiometricProvider {
  async startChallenge(_challengeId: string, _purpose: 'enrollment' | 'request') {
    return { nonce: '' };
  }
  async submitFace(_challengeId: string, _media: Uint8Array): Promise<BiometricVerdict> {
    return 'pending_provider';
  }
  async submitPhrase(_challengeId: string, _media: Uint8Array, _expectedPhrase: string): Promise<BiometricVerdict> {
    return 'pending_provider';
  }
  async getVerdict(_challengeId: string): Promise<BiometricVerdict> {
    return 'pending_provider';
  }
}

export const biometricProvider: BiometricProvider = new PendingBiometricProvider();
