import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { AppDatabase } from '../db.js';
import type { AIEngine } from '../services/ai.js';
import type { RealtimeHub } from '../services/events.js';
import type { MessagePipeline } from '../services/pipeline.js';
import type { ConversationStatus, MessageSource } from '../types.js';

const updateSettingsSchema = z.object({
  business_name: z.string().min(1).max(120).optional(),
  persona: z.string().min(5).max(2000).optional(),
  language_style: z.string().min(3).max(500).optional(),
  greeting_message: z.string().min(1).max(500).optional(),
  fallback_message: z.string().min(1).max(500).optional(),
  escalation_keywords: z.union([z.array(z.string()), z.string()]).optional(),
  global_auto_reply: z.union([z.boolean(), z.number()]).optional(),
  fb_comment_public_reply: z.union([z.boolean(), z.number()]).optional(),
  fb_comment_private_reply: z.union([z.boolean(), z.number()]).optional(),
  messenger_auto_reply: z.union([z.boolean(), z.number()]).optional(),
  whatsapp_auto_reply: z.union([z.boolean(), z.number()]).optional(),
  ai_provider: z.enum(['auto', 'gemini', 'openai', 'mock']).optional(),
  ai_model: z.string().max(100).optional(),
  temperature: z.number().min(0).max(1.2).optional(),
  max_reply_chars: z.number().int().min(80).max(1500).optional(),
});

const knowledgeSchema = z.object({
  title: z.string().min(1).max(120),
  category: z.enum(['pricing', 'shipping', 'location', 'hours', 'policy', 'faq']),
  keywords: z.string().max(500).default(''),
  content: z.string().min(1).max(2000),
  is_active: z.union([z.boolean(), z.number()]).optional(),
});

const channelCreateSchema = z.object({
  type: z.enum(['facebook_page', 'whatsapp']),
  name: z.string().min(1).max(120),
  external_id: z.string().max(120).optional().nullable(),
  display_handle: z.string().max(120).optional().nullable(),
});

const channelUpdateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  external_id: z.string().max(120).optional().nullable(),
  display_handle: z.string().max(120).optional().nullable(),
  is_active: z.union([z.boolean(), z.number()]).optional(),
  auto_reply_enabled: z.union([z.boolean(), z.number()]).optional(),
  comment_private_reply_enabled: z.union([z.boolean(), z.number()]).optional(),
});

const manualReplySchema = z.object({
  text: z.string().min(1).max(2000),
  deliveryType: z.enum(['comment_public', 'comment_private', 'dm', 'whatsapp']).optional(),
});

const simulateSchema = z.object({
  source: z.enum(['fb_comment', 'messenger', 'whatsapp']),
  customerName: z.string().min(1).max(80).default('عميل تجريبي'),
  text: z.string().min(1).max(1000),
});

function toBit(val: boolean | number | undefined): number | undefined {
  if (val === undefined) return undefined;
  return val ? 1 : 0;
}

export function createApiRouter(
  config: AppConfig,
  db: AppDatabase,
  ai: AIEngine,
  pipeline: MessagePipeline,
  hub: RealtimeHub,
): Router {
  const router = Router();

  // Optional API key check for production
  if (config.appApiKey) {
    router.use((req, res, next) => {
      if (req.path === '/events') {
        const qKey = String(req.query.apiKey || '');
        if (qKey === config.appApiKey) {
          next();
          return;
        }
      }
      const headerKey = req.header('x-api-key');
      if (headerKey !== config.appApiKey) {
        res.status(401).json({ error: 'Unauthorized: invalid x-api-key' });
        return;
      }
      next();
    });
  }

  // Server-Sent Events stream for real-time updates in mobile app
  router.get('/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    const unsubscribe = hub.subscribe((event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  // Dashboard summary stats
  router.get('/dashboard', (_req, res) => {
    const settings = db.getAISettings();
    const activeAIProvider = ai.getActiveProviderName(settings);
    const stats = db.getStats(config.demoMode, activeAIProvider);
    const recentLogs = db.getWebhookLogs(8);
    res.json({
      stats,
      settings,
      channels: db.getChannels(),
      recentLogs,
      integrations: {
        facebookConfigured: Boolean(config.fbPageAccessToken && config.fbPageId),
        whatsappConfigured: Boolean(config.waAccessToken && config.waPhoneNumberId),
        geminiConfigured: Boolean(config.geminiApiKey),
        openaiConfigured: Boolean(config.openaiApiKey),
        webhookVerifyTokenSet: Boolean(config.metaWebhookVerifyToken && config.metaWebhookVerifyToken !== 'demo-verify-token'),
        webhookSignatureVerification: Boolean(config.metaAppSecret),
        metaGraphVersion: config.metaGraphVersion,
      },
    });
  });

  // Conversations
  router.get('/conversations', (req, res) => {
    const source = req.query.source as MessageSource | undefined;
    const status = req.query.status as ConversationStatus | undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const validSource = source && ['fb_comment', 'messenger', 'whatsapp'].includes(source) ? source : undefined;
    const validStatus = status && ['open', 'escalated', 'resolved'].includes(status) ? status : undefined;

    res.json({
      conversations: db.listConversations({ source: validSource, status: validStatus, search }),
    });
  });

  router.get('/conversations/:id', (req, res) => {
    const id = Number(req.params.id);
    const conversation = db.getConversation(id);
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const messages = db.getMessages(id);
    res.json({ conversation, messages });
  });

  router.patch('/conversations/:id', (req, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      status: z.enum(['open', 'escalated', 'resolved']).optional(),
      ai_enabled: z.union([z.boolean(), z.number()]).optional(),
      unread_count: z.number().int().min(0).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const updated = db.updateConversation(id, {
      status: parsed.data.status,
      ai_enabled: toBit(parsed.data.ai_enabled),
      unread_count: parsed.data.unread_count,
    });
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    hub.emit('conversation.updated', updated);
    res.json({ conversation: updated });
  });

  router.post('/conversations/:id/reply', async (req, res) => {
    const id = Number(req.params.id);
    const parsed = manualReplySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    try {
      const message = await pipeline.sendManualReply(id, parsed.data.text, parsed.data.deliveryType);
      res.status(201).json({ message, conversation: db.getConversation(id) });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Failed to send reply' });
    }
  });

  // Simulate an incoming Facebook comment / Messenger DM / WhatsApp message (for instant testing)
  router.post('/simulate', async (req, res) => {
    const parsed = simulateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const stamp = Date.now();
    const result = await pipeline.handleIncoming({
      source: parsed.data.source,
      externalThreadId: `sim_thread_${parsed.data.source}_${parsed.data.customerName.replace(/\s+/g, '_')}_${stamp}`,
      externalMessageId: `sim_in_${stamp}`,
      customerId: `sim_user_${stamp}`,
      customerName: parsed.data.customerName,
      text: parsed.data.text,
      isSimulated: true,
    });
    res.status(201).json(result);
  });

  // AI settings
  router.get('/settings', (_req, res) => {
    const settings = db.getAISettings();
    res.json({ settings, activeAIProvider: ai.getActiveProviderName(settings) });
  });

  router.put('/settings', (req, res) => {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const escalationStr =
      d.escalation_keywords === undefined
        ? undefined
        : Array.isArray(d.escalation_keywords)
          ? JSON.stringify(d.escalation_keywords.map((s) => s.trim()).filter(Boolean))
          : JSON.stringify(
              d.escalation_keywords
                .split(/[,،\n]+/)
                .map((s) => s.trim())
                .filter(Boolean),
            );

    const updated = db.updateAISettings({
      business_name: d.business_name,
      persona: d.persona,
      language_style: d.language_style,
      greeting_message: d.greeting_message,
      fallback_message: d.fallback_message,
      escalation_keywords: escalationStr,
      global_auto_reply: toBit(d.global_auto_reply),
      fb_comment_public_reply: toBit(d.fb_comment_public_reply),
      fb_comment_private_reply: toBit(d.fb_comment_private_reply),
      messenger_auto_reply: toBit(d.messenger_auto_reply),
      whatsapp_auto_reply: toBit(d.whatsapp_auto_reply),
      ai_provider: d.ai_provider,
      ai_model: d.ai_model,
      temperature: d.temperature,
      max_reply_chars: d.max_reply_chars,
    });
    hub.emit('settings.updated', updated);
    res.json({ settings: updated, activeAIProvider: ai.getActiveProviderName(updated) });
  });

  // Knowledge base CRUD
  router.get('/knowledge', (_req, res) => {
    res.json({ items: db.listKnowledge() });
  });

  router.post('/knowledge', (req, res) => {
    const parsed = knowledgeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const item = db.createKnowledge({
      title: parsed.data.title,
      category: parsed.data.category,
      keywords: parsed.data.keywords,
      content: parsed.data.content,
      is_active: toBit(parsed.data.is_active) ?? 1,
    });
    hub.emit('knowledge.updated', item);
    res.status(201).json({ item });
  });

  router.put('/knowledge/:id', (req, res) => {
    const id = Number(req.params.id);
    const parsed = knowledgeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const updated = db.updateKnowledge(id, {
      title: parsed.data.title,
      category: parsed.data.category,
      keywords: parsed.data.keywords,
      content: parsed.data.content,
      is_active: toBit(parsed.data.is_active),
    });
    if (!updated) {
      res.status(404).json({ error: 'Knowledge item not found' });
      return;
    }
    hub.emit('knowledge.updated', updated);
    res.json({ item: updated });
  });

  router.delete('/knowledge/:id', (req, res) => {
    const id = Number(req.params.id);
    const ok = db.deleteKnowledge(id);
    if (!ok) {
      res.status(404).json({ error: 'Knowledge item not found' });
      return;
    }
    hub.emit('knowledge.updated', { id, deleted: true });
    res.json({ deleted: true });
  });

  // Channels CRUD (starts with 1 FB Page + 1 WhatsApp number, scalable to more)
  router.get('/channels', (_req, res) => {
    res.json({ channels: db.getChannels() });
  });

  router.post('/channels', (req, res) => {
    const parsed = channelCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const channel = db.createChannel(parsed.data);
    hub.emit('channel.updated', channel);
    res.status(201).json({ channel });
  });

  router.patch('/channels/:id', (req, res) => {
    const id = Number(req.params.id);
    const parsed = channelUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const updated = db.updateChannel(id, {
      name: parsed.data.name,
      external_id: parsed.data.external_id,
      display_handle: parsed.data.display_handle,
      is_active: toBit(parsed.data.is_active),
      auto_reply_enabled: toBit(parsed.data.auto_reply_enabled),
      comment_private_reply_enabled: toBit(parsed.data.comment_private_reply_enabled),
    });
    if (!updated) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    hub.emit('channel.updated', updated);
    res.json({ channel: updated });
  });

  // Webhook logs
  router.get('/logs', (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    res.json({ logs: db.getWebhookLogs(limit) });
  });

  return router;
}
