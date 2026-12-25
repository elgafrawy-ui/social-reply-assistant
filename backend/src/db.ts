import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from './config.js';
import type {
  AISettingsRecord,
  ChannelRecord,
  ConversationRecord,
  ConversationStatus,
  DashboardStats,
  DeliveryType,
  KnowledgeCategory,
  KnowledgeItem,
  MessageRecord,
  MessageSender,
  MessageSource,
  MetaStatus,
  WebhookLogRecord,
} from './types.js';

export class AppDatabase {
  public readonly db: DatabaseSync;

  constructor(private readonly dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS channels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK (type IN ('facebook_page', 'whatsapp')),
        name TEXT NOT NULL,
        external_id TEXT,
        display_handle TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        auto_reply_enabled INTEGER NOT NULL DEFAULT 1,
        comment_private_reply_enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS ai_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        business_name TEXT NOT NULL,
        persona TEXT NOT NULL,
        language_style TEXT NOT NULL,
        greeting_message TEXT NOT NULL,
        fallback_message TEXT NOT NULL,
        escalation_keywords TEXT NOT NULL,
        global_auto_reply INTEGER NOT NULL DEFAULT 1,
        fb_comment_public_reply INTEGER NOT NULL DEFAULT 1,
        fb_comment_private_reply INTEGER NOT NULL DEFAULT 1,
        messenger_auto_reply INTEGER NOT NULL DEFAULT 1,
        whatsapp_auto_reply INTEGER NOT NULL DEFAULT 1,
        ai_provider TEXT NOT NULL DEFAULT 'auto' CHECK (ai_provider IN ('auto', 'gemini', 'openai', 'mock')),
        ai_model TEXT NOT NULL DEFAULT '',
        temperature REAL NOT NULL DEFAULT 0.4,
        max_reply_chars INTEGER NOT NULL DEFAULT 420,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS knowledge_base (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('pricing', 'shipping', 'location', 'hours', 'policy', 'faq')),
        keywords TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
        source TEXT NOT NULL CHECK (source IN ('fb_comment', 'messenger', 'whatsapp')),
        external_thread_id TEXT NOT NULL,
        external_post_id TEXT,
        customer_id TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'escalated', 'resolved')),
        ai_enabled INTEGER NOT NULL DEFAULT 1,
        unread_count INTEGER NOT NULL DEFAULT 0,
        last_message_preview TEXT NOT NULL DEFAULT '',
        last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (channel_id, source, external_thread_id)
      );

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        external_message_id TEXT UNIQUE,
        sender TEXT NOT NULL CHECK (sender IN ('customer', 'ai', 'human')),
        delivery_type TEXT NOT NULL CHECK (delivery_type IN ('comment_public', 'comment_private', 'dm', 'whatsapp')),
        text TEXT NOT NULL,
        meta_status TEXT NOT NULL CHECK (meta_status IN ('simulated', 'sent', 'failed', 'received')),
        meta_error TEXT,
        ai_confidence REAL,
        ai_provider_used TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS webhook_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,
        event_type TEXT NOT NULL,
        summary TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('processed', 'ignored', 'error')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_conversations_last_message ON conversations(last_message_at DESC);
      CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at ASC);
    `);
  }

  public ensureDefaults(config: AppConfig): void {
    const channelCount = this.db.prepare('SELECT COUNT(*) as c FROM channels').get() as { c: number };
    if (channelCount.c === 0) {
      this.db
        .prepare(
          `INSERT INTO channels (type, name, external_id, display_handle, is_active, auto_reply_enabled, comment_private_reply_enabled)
           VALUES (?, ?, ?, ?, 1, 1, 1)`,
        )
        .run('facebook_page', config.fbPageName || 'صفحتي على فيسبوك', config.fbPageId || null, config.fbPageId || 'fb-demo-page');

      this.db
        .prepare(
          `INSERT INTO channels (type, name, external_id, display_handle, is_active, auto_reply_enabled, comment_private_reply_enabled)
           VALUES (?, ?, ?, ?, 1, 1, 0)`,
        )
        .run('whatsapp', 'واتساب بيزنس', config.waPhoneNumberId || null, config.waDisplayPhone || '+20 10 0000 0000');
    }

    const settings = this.db.prepare('SELECT id FROM ai_settings WHERE id = 1').get();
    if (!settings) {
      const defaultEscalations = ['شكوى', 'مشكلة', 'استرجاع', 'فلوسي', 'نصب', 'مدير', 'مسؤول', 'بشري', 'تأخير كبير', 'مكسور'];
      this.db
        .prepare(
          `INSERT INTO ai_settings (
            id, business_name, persona, language_style, greeting_message, fallback_message,
            escalation_keywords, global_auto_reply, fb_comment_public_reply, fb_comment_private_reply,
            messenger_auto_reply, whatsapp_auto_reply, ai_provider, ai_model, temperature, max_reply_chars
          ) VALUES (1, ?, ?, ?, ?, ?, ?, 1, 1, 1, 1, 1, 'auto', '', 0.4, 420)`,
        )
        .run(
          'متجر النور',
          'إنت مساعد خدمة عملاء ذكي ومحترم وعملي، بتمثل الصفحة وبترد على استفسارات العملاء بدقة وبساطة بناءً على قاعدة المعرفة فقط. لو المعلومة مش متوفرة أو العميل عنده شكوى حساسة، اعتذر بلطف ووضّح إنك هتحوّل الرسالة للفريق المختص.',
          'لهجة مصرية مهذبة وخفيفة ومباشرة (زي: أهلاً بيك، تحت أمرك، تفاصيل الشحن كذا)، ولو العميل كتب بالإنجليزي رد بالإنجليزي.',
          'أهلاً بحضرتك يا فندم! نورتنا، أقدر أساعدك بإيه النهارده؟',
          'شكراً لتواصلك معانا يا فندم. سؤالك وصلنا وهحوّله فوراً لأحد مسؤولي الخدمة للرد عليك بأدق تفصيل في أقرب وقت.',
          JSON.stringify(defaultEscalations),
        );
    }
  }

  public getChannels(): ChannelRecord[] {
    return this.db.prepare('SELECT * FROM channels ORDER BY id ASC').all() as unknown as ChannelRecord[];
  }

  public getChannelById(id: number): ChannelRecord | undefined {
    return this.db.prepare('SELECT * FROM channels WHERE id = ?').get(id) as unknown as ChannelRecord | undefined;
  }

  public getChannelByTypeAndExternalId(type: 'facebook_page' | 'whatsapp', externalId?: string): ChannelRecord | undefined {
    if (externalId) {
      const exact = this.db
        .prepare('SELECT * FROM channels WHERE type = ? AND external_id = ? LIMIT 1')
        .get(type, externalId) as unknown as ChannelRecord | undefined;
      if (exact) return exact;
    }
    return this.db
      .prepare('SELECT * FROM channels WHERE type = ? AND is_active = 1 ORDER BY id ASC LIMIT 1')
      .get(type) as unknown as ChannelRecord | undefined;
  }

  public createChannel(input: {
    type: 'facebook_page' | 'whatsapp';
    name: string;
    external_id?: string | null;
    display_handle?: string | null;
  }): ChannelRecord {
    const result = this.db
      .prepare(
        `INSERT INTO channels (type, name, external_id, display_handle, is_active, auto_reply_enabled, comment_private_reply_enabled)
         VALUES (?, ?, ?, ?, 1, 1, ?)`,
      )
      .run(input.type, input.name, input.external_id ?? null, input.display_handle ?? null, input.type === 'facebook_page' ? 1 : 0);
    return this.getChannelById(Number(result.lastInsertRowid))!;
  }

  public updateChannel(
    id: number,
    patch: Partial<Pick<ChannelRecord, 'name' | 'external_id' | 'display_handle' | 'is_active' | 'auto_reply_enabled' | 'comment_private_reply_enabled'>>,
  ): ChannelRecord | undefined {
    const existing = this.getChannelById(id);
    if (!existing) return undefined;
    this.db
      .prepare(
        `UPDATE channels
         SET name = ?, external_id = ?, display_handle = ?, is_active = ?, auto_reply_enabled = ?, comment_private_reply_enabled = ?
         WHERE id = ?`,
      )
      .run(
        patch.name ?? existing.name,
        patch.external_id !== undefined ? patch.external_id : existing.external_id,
        patch.display_handle !== undefined ? patch.display_handle : existing.display_handle,
        patch.is_active ?? existing.is_active,
        patch.auto_reply_enabled ?? existing.auto_reply_enabled,
        patch.comment_private_reply_enabled ?? existing.comment_private_reply_enabled,
        id,
      );
    return this.getChannelById(id);
  }

  public getAISettings(): AISettingsRecord {
    return this.db.prepare('SELECT * FROM ai_settings WHERE id = 1').get() as unknown as AISettingsRecord;
  }

  public updateAISettings(patch: Partial<Omit<AISettingsRecord, 'id' | 'updated_at'>>): AISettingsRecord {
    const current = this.getAISettings();
    this.db
      .prepare(
        `UPDATE ai_settings
         SET business_name = ?, persona = ?, language_style = ?, greeting_message = ?, fallback_message = ?,
             escalation_keywords = ?, global_auto_reply = ?, fb_comment_public_reply = ?,
             fb_comment_private_reply = ?, messenger_auto_reply = ?, whatsapp_auto_reply = ?,
             ai_provider = ?, ai_model = ?, temperature = ?, max_reply_chars = ?, updated_at = datetime('now')
         WHERE id = 1`,
      )
      .run(
        patch.business_name ?? current.business_name,
        patch.persona ?? current.persona,
        patch.language_style ?? current.language_style,
        patch.greeting_message ?? current.greeting_message,
        patch.fallback_message ?? current.fallback_message,
        patch.escalation_keywords ?? current.escalation_keywords,
        patch.global_auto_reply ?? current.global_auto_reply,
        patch.fb_comment_public_reply ?? current.fb_comment_public_reply,
        patch.fb_comment_private_reply ?? current.fb_comment_private_reply,
        patch.messenger_auto_reply ?? current.messenger_auto_reply,
        patch.whatsapp_auto_reply ?? current.whatsapp_auto_reply,
        patch.ai_provider ?? current.ai_provider,
        patch.ai_model ?? current.ai_model,
        patch.temperature ?? current.temperature,
        patch.max_reply_chars ?? current.max_reply_chars,
      );
    return this.getAISettings();
  }

  public listKnowledge(activeOnly = false): KnowledgeItem[] {
    const sql = activeOnly
      ? 'SELECT * FROM knowledge_base WHERE is_active = 1 ORDER BY id DESC'
      : 'SELECT * FROM knowledge_base ORDER BY id DESC';
    return this.db.prepare(sql).all() as unknown as KnowledgeItem[];
  }

  public createKnowledge(input: { title: string; category: KnowledgeCategory; keywords: string; content: string; is_active?: number }): KnowledgeItem {
    const res = this.db
      .prepare(
        `INSERT INTO knowledge_base (title, category, keywords, content, is_active)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(input.title, input.category, input.keywords, input.content, input.is_active ?? 1);
    return this.db.prepare('SELECT * FROM knowledge_base WHERE id = ?').get(Number(res.lastInsertRowid)) as unknown as KnowledgeItem;
  }

  public updateKnowledge(
    id: number,
    patch: Partial<Pick<KnowledgeItem, 'title' | 'category' | 'keywords' | 'content' | 'is_active'>>,
  ): KnowledgeItem | undefined {
    const existing = this.db.prepare('SELECT * FROM knowledge_base WHERE id = ?').get(id) as unknown as KnowledgeItem | undefined;
    if (!existing) return undefined;
    this.db
      .prepare(
        `UPDATE knowledge_base
         SET title = ?, category = ?, keywords = ?, content = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(
        patch.title ?? existing.title,
        patch.category ?? existing.category,
        patch.keywords ?? existing.keywords,
        patch.content ?? existing.content,
        patch.is_active ?? existing.is_active,
        id,
      );
    return this.db.prepare('SELECT * FROM knowledge_base WHERE id = ?').get(id) as unknown as KnowledgeItem;
  }

  public deleteKnowledge(id: number): boolean {
    const res = this.db.prepare('DELETE FROM knowledge_base WHERE id = ?').run(id);
    return res.changes > 0;
  }

  public listConversations(filters?: { source?: MessageSource; status?: ConversationStatus; search?: string }): ConversationRecord[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filters?.source) {
      clauses.push('c.source = ?');
      params.push(filters.source);
    }
    if (filters?.status) {
      clauses.push('c.status = ?');
      params.push(filters.status);
    }
    if (filters?.search?.trim()) {
      clauses.push('(c.customer_name LIKE ? OR c.last_message_preview LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `
      SELECT c.*, ch.name as channel_name
      FROM conversations c
      JOIN channels ch ON ch.id = c.channel_id
      ${where}
      ORDER BY c.last_message_at DESC, c.id DESC
    `;
    return this.db.prepare(sql).all(...params) as unknown as ConversationRecord[];
  }

  public getConversation(id: number): ConversationRecord | undefined {
    return this.db
      .prepare(
        `SELECT c.*, ch.name as channel_name
         FROM conversations c
         JOIN channels ch ON ch.id = c.channel_id
         WHERE c.id = ?`,
      )
      .get(id) as unknown as ConversationRecord | undefined;
  }

  public findOrCreateConversation(input: {
    channelId: number;
    source: MessageSource;
    externalThreadId: string;
    externalPostId?: string | null;
    customerId: string;
    customerName: string;
    timestamp?: string;
  }): ConversationRecord {
    const existing = this.db
      .prepare(
        `SELECT * FROM conversations WHERE channel_id = ? AND source = ? AND external_thread_id = ? LIMIT 1`,
      )
      .get(input.channelId, input.source, input.externalThreadId) as unknown as ConversationRecord | undefined;
    if (existing) {
      return this.getConversation(existing.id)!;
    }
    const ts = input.timestamp || new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO conversations (channel_id, source, external_thread_id, external_post_id, customer_id, customer_name, status, ai_enabled, unread_count, last_message_preview, last_message_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', 1, 0, '', ?, ?)`,
      )
      .run(
        input.channelId,
        input.source,
        input.externalThreadId,
        input.externalPostId ?? null,
        input.customerId,
        input.customerName,
        ts,
        ts,
      );
    return this.getConversation(Number(res.lastInsertRowid))!;
  }

  public updateConversation(
    id: number,
    patch: Partial<Pick<ConversationRecord, 'status' | 'ai_enabled' | 'unread_count'>>,
  ): ConversationRecord | undefined {
    const existing = this.getConversation(id);
    if (!existing) return undefined;
    this.db
      .prepare(`UPDATE conversations SET status = ?, ai_enabled = ?, unread_count = ? WHERE id = ?`)
      .run(patch.status ?? existing.status, patch.ai_enabled ?? existing.ai_enabled, patch.unread_count ?? existing.unread_count, id);
    return this.getConversation(id);
  }

  public hasExternalMessage(externalMessageId: string): boolean {
    const row = this.db
      .prepare('SELECT id FROM messages WHERE external_message_id = ? LIMIT 1')
      .get(externalMessageId);
    return Boolean(row);
  }

  public addMessage(input: {
    conversationId: number;
    externalMessageId?: string | null;
    sender: MessageSender;
    deliveryType: DeliveryType;
    text: string;
    metaStatus: MetaStatus;
    metaError?: string | null;
    aiConfidence?: number | null;
    aiProviderUsed?: string | null;
    timestamp?: string;
    incrementUnread?: boolean;
  }): MessageRecord {
    const ts = input.timestamp || new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO messages (conversation_id, external_message_id, sender, delivery_type, text, meta_status, meta_error, ai_confidence, ai_provider_used, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.conversationId,
        input.externalMessageId ?? null,
        input.sender,
        input.deliveryType,
        input.text,
        input.metaStatus,
        input.metaError ?? null,
        input.aiConfidence ?? null,
        input.aiProviderUsed ?? null,
        ts,
      );

    const preview = input.text.length > 100 ? `${input.text.slice(0, 97)}...` : input.text;
    const unreadDelta = input.incrementUnread ? 1 : 0;
    this.db
      .prepare(
        `UPDATE conversations
         SET last_message_preview = ?, last_message_at = ?, unread_count = unread_count + ?
         WHERE id = ?`,
      )
      .run(preview, ts, unreadDelta, input.conversationId);

    return this.db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(res.lastInsertRowid)) as unknown as MessageRecord;
  }

  public getMessages(conversationId: number, limit = 100): MessageRecord[] {
    return this.db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, id ASC LIMIT ?')
      .all(conversationId, limit) as unknown as MessageRecord[];
  }

  public logWebhook(source: string, eventType: string, summary: string, status: 'processed' | 'ignored' | 'error'): WebhookLogRecord {
    const res = this.db
      .prepare(`INSERT INTO webhook_logs (source, event_type, summary, status) VALUES (?, ?, ?, ?)`)
      .run(source, eventType, summary, status);
    return this.db.prepare('SELECT * FROM webhook_logs WHERE id = ?').get(Number(res.lastInsertRowid)) as unknown as WebhookLogRecord;
  }

  public getWebhookLogs(limit = 30): WebhookLogRecord[] {
    return this.db
      .prepare('SELECT * FROM webhook_logs ORDER BY id DESC LIMIT ?')
      .all(limit) as unknown as WebhookLogRecord[];
  }

  public getStats(demoMode: boolean, activeAIProvider: string): DashboardStats {
    const convCounts = this.db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_count,
           SUM(CASE WHEN status = 'escalated' THEN 1 ELSE 0 END) as escalated_count,
           SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved_count,
           COALESCE(SUM(unread_count), 0) as unread_total
         FROM conversations`,
      )
      .get() as Record<string, number>;

    const msgCounts = this.db
      .prepare(
        `SELECT
           SUM(CASE WHEN sender = 'customer' THEN 1 ELSE 0 END) as customer_messages,
           SUM(CASE WHEN sender = 'ai' THEN 1 ELSE 0 END) as ai_replies,
           SUM(CASE WHEN sender = 'human' THEN 1 ELSE 0 END) as human_replies
         FROM messages`,
      )
      .get() as Record<string, number>;

    const sourceRows = this.db
      .prepare('SELECT source, COUNT(*) as count FROM conversations GROUP BY source')
      .all() as { source: MessageSource; count: number }[];

    const bySource: Record<MessageSource, number> = {
      fb_comment: 0,
      messenger: 0,
      whatsapp: 0,
    };
    for (const row of sourceRows) {
      bySource[row.source] = row.count;
    }

    const aiReplies = msgCounts.ai_replies || 0;
    const humanReplies = msgCounts.human_replies || 0;
    const totalReplies = aiReplies + humanReplies;
    const aiResolutionRate = totalReplies > 0 ? Math.round((aiReplies / totalReplies) * 100) : 0;

    return {
      totalConversations: convCounts.total || 0,
      openCount: convCounts.open_count || 0,
      escalatedCount: convCounts.escalated_count || 0,
      resolvedCount: convCounts.resolved_count || 0,
      unreadTotal: convCounts.unread_total || 0,
      customerMessages: msgCounts.customer_messages || 0,
      aiReplies,
      humanReplies,
      aiResolutionRate,
      bySource,
      demoMode,
      activeAIProvider,
    };
  }

  public close(): void {
    this.db.close();
  }
}
