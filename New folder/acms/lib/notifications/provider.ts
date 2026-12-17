/** Server-only notification provider contract. Never import secrets into client components. */
export type NotificationChannel = 'RUBIKA' | 'BALE' | 'SMS' | 'EMAIL' | 'IN_APP';
export type DeliveryResult = { ok: true; providerMessageId?: string } | { ok: false; errorCode: string };
export type OutboundMessage = { recipient: string; text: string; language: 'fa' | 'ps' | 'en'; templateKey: string };
export interface NotificationProvider {
  readonly channel: NotificationChannel;
  send(message: OutboundMessage): Promise<DeliveryResult>;
}
/** Fails closed; never reports a false delivery when credentials/provider are absent. */
export class NotConfiguredProvider implements NotificationProvider {
  constructor(readonly channel: NotificationChannel) {}
  async send(_message: OutboundMessage): Promise<DeliveryResult> {
    return { ok: false, errorCode: `${this.channel}_NOT_CONFIGURED` };
  }
}
