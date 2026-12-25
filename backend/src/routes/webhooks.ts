import { Router } from 'express';
import type { AppConfig } from '../config.js';
import type { AppDatabase } from '../db.js';
import type { MetaGraphClient } from '../services/meta.js';
import type { MessagePipeline } from '../services/pipeline.js';

interface RawBodyRequest {
  rawBody?: Buffer;
}

export function createWebhookRouter(config: AppConfig, db: AppDatabase, meta: MetaGraphClient, pipeline: MessagePipeline): Router {
  const router = Router();

  // Meta webhook verification handshake
  router.get('/meta', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === config.metaWebhookVerifyToken) {
      db.logWebhook('meta', 'verify', 'تم التحقق من Webhook بنجاح', 'processed');
      res.status(200).send(String(challenge || ''));
      return;
    }

    db.logWebhook('meta', 'verify', 'فشل التحقق من verify_token', 'error');
    res.sendStatus(403);
  });

  // Meta webhook receiver (Facebook Page Comments, Messenger DMs, WhatsApp Cloud API)
  router.post('/meta', async (req, res) => {
    const rawBody = (req as unknown as RawBodyRequest).rawBody ?? Buffer.from(JSON.stringify(req.body || {}));
    const sigHeader = req.header('x-hub-signature-256');

    if (!meta.verifyWebhookSignature(rawBody, sigHeader)) {
      db.logWebhook('meta', 'signature', 'توقيع HMAC غير صالح - تم رفض الطلب', 'error');
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    const body = req.body as Record<string, any>;
    const objectType = body?.object;

    // Acknowledge immediately to satisfy Meta webhook timeout guidelines when running async
    const tasks: Promise<unknown>[] = [];

    if (objectType === 'page' && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        const pageId = String(entry.id || '');

        // 1) Facebook Messenger events
        if (Array.isArray(entry.messaging)) {
          for (const event of entry.messaging) {
            if (event.message?.is_echo) continue;
            const senderId = String(event.sender?.id || '');
            const text = event.message?.text;
            if (!senderId || !text || senderId === pageId) continue;

            tasks.push(
              pipeline.handleIncoming({
                source: 'messenger',
                externalChannelId: pageId,
                externalThreadId: senderId,
                externalMessageId: event.message?.mid,
                customerId: senderId,
                customerName: event.sender?.name || `مستخدم ماسنجر ${senderId.slice(-4)}`,
                text: String(text),
                timestamp: event.timestamp ? new Date(Number(event.timestamp)).toISOString() : undefined,
              }),
            );
          }
        }

        // 2) Facebook Page Feed Comment events
        if (Array.isArray(entry.changes)) {
          for (const change of entry.changes) {
            if (change.field !== 'feed') continue;
            const val = change.value || {};
            if (val.item !== 'comment' || val.verb !== 'add') continue;
            const fromId = String(val.from?.id || '');
            if (pageId && fromId === pageId) continue; // ignore page's own comments
            const text = val.message;
            const commentId = String(val.comment_id || '');
            if (!commentId || !text) continue;

            tasks.push(
              pipeline.handleIncoming({
                source: 'fb_comment',
                externalChannelId: pageId,
                externalThreadId: commentId,
                externalMessageId: commentId,
                externalPostId: val.post_id ? String(val.post_id) : undefined,
                customerId: fromId || commentId,
                customerName: val.from?.name || 'معلق على فيسبوك',
                text: String(text),
                timestamp: val.created_time ? new Date(Number(val.created_time) * 1000).toISOString() : undefined,
              }),
            );
          }
        }
      }
    } else if (objectType === 'whatsapp_business_account' && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        if (!Array.isArray(entry.changes)) continue;
        for (const change of entry.changes) {
          if (change.field !== 'messages') continue;
          const value = change.value || {};
          const phoneNumberId = String(value.metadata?.phone_number_id || '');
          const contacts = Array.isArray(value.contacts) ? value.contacts : [];
          const contactMap = new Map<string, string>();
          for (const c of contacts) {
            if (c.wa_id && c.profile?.name) {
              contactMap.set(String(c.wa_id), String(c.profile.name));
            }
          }

          if (Array.isArray(value.messages)) {
            for (const msg of value.messages) {
              const from = String(msg.from || '');
              const text = msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title;
              if (!from || !text) continue;

              tasks.push(
                pipeline.handleIncoming({
                  source: 'whatsapp',
                  externalChannelId: phoneNumberId,
                  externalThreadId: from,
                  externalMessageId: msg.id ? String(msg.id) : undefined,
                  customerId: from,
                  customerName: contactMap.get(from) || `عميل واتساب ${from.slice(-4)}`,
                  text: String(text),
                  timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : undefined,
                }),
              );
            }
          }
        }
      }
    }

    try {
      await Promise.all(tasks);
      res.status(200).json({ received: true, processed: tasks.length });
    } catch (err) {
      db.logWebhook('meta', 'process_error', err instanceof Error ? err.message : 'Unknown error', 'error');
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  });

  return router;
}
