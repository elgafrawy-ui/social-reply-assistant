import crypto from 'node:crypto';
import type { AppConfig } from '../config.js';
import type { MetaStatus } from '../types.js';

export interface MetaSendResult {
  status: MetaStatus;
  externalMessageId?: string;
  error?: string;
}

export class MetaGraphClient {
  constructor(private readonly config: AppConfig) {}

  private get baseUrl(): string {
    return `https://graph.facebook.com/${this.config.metaGraphVersion}`;
  }

  public verifyWebhookSignature(rawBody: Buffer, signatureHeader?: string): boolean {
    if (!this.config.metaAppSecret) {
      // Allow local/demo testing when META_APP_SECRET is not configured yet
      return true;
    }
    if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
      return false;
    }
    const expected = 'sha256=' + crypto.createHmac('sha256', this.config.metaAppSecret).update(rawBody).digest('hex');
    const a = Buffer.from(signatureHeader, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  public async replyToFacebookCommentPublic(commentId: string, message: string, forceSimulate = false): Promise<MetaSendResult> {
    if (forceSimulate || this.config.demoMode || !this.config.fbPageAccessToken) {
      return {
        status: 'simulated',
        externalMessageId: `sim_fb_pub_${Date.now()}`,
      };
    }
    try {
      const res = await fetch(`${this.baseUrl}/${encodeURIComponent(commentId)}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.fbPageAccessToken}`,
        },
        body: JSON.stringify({ message }),
      });
      const data = (await res.json()) as { id?: string; error?: { message?: string } };
      if (!res.ok) {
        return { status: 'failed', error: data.error?.message || `HTTP ${res.status}` };
      }
      return { status: 'sent', externalMessageId: data.id };
    } catch (err) {
      return { status: 'failed', error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async sendFacebookCommentPrivateReply(
    pageId: string,
    commentId: string,
    message: string,
    forceSimulate = false,
  ): Promise<MetaSendResult> {
    if (forceSimulate || this.config.demoMode || !this.config.fbPageAccessToken) {
      return {
        status: 'simulated',
        externalMessageId: `sim_fb_priv_${Date.now()}`,
      };
    }
    try {
      const targetPage = pageId || this.config.fbPageId || 'me';
      const res = await fetch(`${this.baseUrl}/${encodeURIComponent(targetPage)}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.fbPageAccessToken}`,
        },
        body: JSON.stringify({
          recipient: { comment_id: commentId },
          message: { text: message },
        }),
      });
      const data = (await res.json()) as { message_id?: string; error?: { message?: string } };
      if (!res.ok) {
        return { status: 'failed', error: data.error?.message || `HTTP ${res.status}` };
      }
      return { status: 'sent', externalMessageId: data.message_id };
    } catch (err) {
      return { status: 'failed', error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async sendMessengerMessage(recipientId: string, message: string, forceSimulate = false): Promise<MetaSendResult> {
    if (forceSimulate || this.config.demoMode || !this.config.fbPageAccessToken) {
      return {
        status: 'simulated',
        externalMessageId: `sim_msgr_${Date.now()}`,
      };
    }
    try {
      const pageId = this.config.fbPageId || 'me';
      const res = await fetch(`${this.baseUrl}/${encodeURIComponent(pageId)}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.fbPageAccessToken}`,
        },
        body: JSON.stringify({
          recipient: { id: recipientId },
          messaging_type: 'RESPONSE',
          message: { text: message },
        }),
      });
      const data = (await res.json()) as { message_id?: string; error?: { message?: string } };
      if (!res.ok) {
        return { status: 'failed', error: data.error?.message || `HTTP ${res.status}` };
      }
      return { status: 'sent', externalMessageId: data.message_id };
    } catch (err) {
      return { status: 'failed', error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async sendWhatsAppMessage(
    phoneNumberId: string,
    toPhone: string,
    message: string,
    forceSimulate = false,
  ): Promise<MetaSendResult> {
    if (forceSimulate || this.config.demoMode || !this.config.waAccessToken) {
      return {
        status: 'simulated',
        externalMessageId: `sim_wa_${Date.now()}`,
      };
    }
    try {
      const targetPhoneId = phoneNumberId || this.config.waPhoneNumberId;
      if (!targetPhoneId) {
        return { status: 'failed', error: 'WA_PHONE_NUMBER_ID is missing' };
      }
      const res = await fetch(`${this.baseUrl}/${encodeURIComponent(targetPhoneId)}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.waAccessToken}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toPhone,
          type: 'text',
          text: { body: message },
        }),
      });
      const data = (await res.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
      if (!res.ok) {
        return { status: 'failed', error: data.error?.message || `HTTP ${res.status}` };
      }
      return { status: 'sent', externalMessageId: data.messages?.[0]?.id };
    } catch (err) {
      return { status: 'failed', error: err instanceof Error ? err.message : 'Network error' };
    }
  }
}
