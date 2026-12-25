import type { AppConfig } from '../config.js';
import type { AISettingsRecord, KnowledgeItem, MessageRecord, MessageSource } from '../types.js';

export interface AIDecision {
  replyText: string;
  publicCommentReply?: string;
  shouldEscalate: boolean;
  confidence: number;
  providerUsed: string;
  reason?: string;
}

export class AIEngine {
  constructor(private readonly config: AppConfig) {}

  public getActiveProviderName(settings: AISettingsRecord): string {
    if (settings.ai_provider === 'mock') return 'mock-egyptian';
    if (settings.ai_provider === 'gemini') return this.config.geminiApiKey ? 'gemini' : 'mock-egyptian (no key)';
    if (settings.ai_provider === 'openai') return this.config.openaiApiKey ? 'openai' : 'mock-egyptian (no key)';
    if (this.config.geminiApiKey) return 'gemini';
    if (this.config.openaiApiKey) return 'openai';
    return 'mock-egyptian';
  }

  public async generateReply(params: {
    source: MessageSource;
    customerName: string;
    incomingText: string;
    history: MessageRecord[];
    settings: AISettingsRecord;
    knowledge: KnowledgeItem[];
  }): Promise<AIDecision> {
    const { source, customerName, incomingText, history, settings, knowledge } = params;
    const escalationKeywords = this.parseEscalationKeywords(settings.escalation_keywords);
    const matchedEscalation = escalationKeywords.find((kw) => kw && incomingText.toLowerCase().includes(kw.toLowerCase()));

    // Deterministic safety escalation before calling LLM
    if (matchedEscalation) {
      return {
        replyText: `آسفين جداً يا ${this.firstName(customerName)} لو في أي إزعاج. وصلتنا رسالتك وحوّلناها فوراً لأحد المسؤولين وهيتواصل معاك في أقرب وقت لحل الموضوع.`,
        publicCommentReply: `أهلاً يا ${this.firstName(customerName)}، بعتنالك حالاً على الخاص وهنتابع معاك فوراً لحل الموضوع.`,
        shouldEscalate: true,
        confidence: 0.45,
        providerUsed: 'escalation-guard',
        reason: `تطابق مع كلمة تصعيد: ${matchedEscalation}`,
      };
    }

    const activeProvider = this.resolveProvider(settings);

    if (activeProvider === 'gemini') {
      try {
        return await this.callGemini(params, settings.ai_model || this.config.geminiModel);
      } catch (err) {
        const fallback = this.runMockEgyptian(source, customerName, incomingText, settings, knowledge);
        return {
          ...fallback,
          reason: `Gemini fallback: ${err instanceof Error ? err.message : 'unknown error'}`,
        };
      }
    }

    if (activeProvider === 'openai') {
      try {
        return await this.callOpenAI(params, settings.ai_model || this.config.openaiModel);
      } catch (err) {
        const fallback = this.runMockEgyptian(source, customerName, incomingText, settings, knowledge);
        return {
          ...fallback,
          reason: `OpenAI fallback: ${err instanceof Error ? err.message : 'unknown error'}`,
        };
      }
    }

    return this.runMockEgyptian(source, customerName, incomingText, settings, knowledge);
  }

  private resolveProvider(settings: AISettingsRecord): 'gemini' | 'openai' | 'mock' {
    if (settings.ai_provider === 'mock') return 'mock';
    if (settings.ai_provider === 'gemini') return this.config.geminiApiKey ? 'gemini' : 'mock';
    if (settings.ai_provider === 'openai') return this.config.openaiApiKey ? 'openai' : 'mock';
    if (this.config.geminiApiKey) return 'gemini';
    if (this.config.openaiApiKey) return 'openai';
    return 'mock';
  }

  private buildSystemPrompt(source: MessageSource, customerName: string, settings: AISettingsRecord, knowledge: KnowledgeItem[]): string {
    const kbText = knowledge.length
      ? knowledge.map((k) => `- [${k.title}] (${k.category}): ${k.content}`).join('\n')
      : 'لا توجد بيانات مضافة في قاعدة المعرفة حالياً.';

    const channelNote =
      source === 'fb_comment'
        ? 'الرسالة القادمة عبارة عن تعليق عام على بوست فيسبوك. جهّز رد عام قصير جداً ولطيف في public_comment_reply (بدون أسعار تفصيلية إن أمكن أو مع دعوة للخاص)، وجهّز الرد التفصيلي في reply.'
        : source === 'whatsapp'
          ? 'الرسالة قادمة من واتساب بيزنس.'
          : 'الرسالة قادمة من فيسبوك ماسنجر.';

    return [
      `أنت المساعد الذكي لخدمة عملاء "${settings.business_name}".`,
      `الشخصية: ${settings.persona}`,
      `أسلوب اللغة: ${settings.language_style}`,
      channelNote,
      `اسم العميل: ${customerName}`,
      `الحد الأقصى التقريبي للرد: ${settings.max_reply_chars} حرف.`,
      '',
      'قاعدة المعرفة الرسمية (لا تخترع أي سعر أو معلومة خارجها):',
      kbText,
      '',
      'أرجع JSON صالح فقط بهذا الشكل بدون أي نص خارجه:',
      '{"reply":"...","public_comment_reply":"...","should_escalate":false,"confidence":0.9,"reason":"..."}',
    ].join('\n');
  }

  private async callGemini(
    params: {
      source: MessageSource;
      customerName: string;
      incomingText: string;
      history: MessageRecord[];
      settings: AISettingsRecord;
      knowledge: KnowledgeItem[];
    },
    model: string,
  ): Promise<AIDecision> {
    const systemPrompt = this.buildSystemPrompt(params.source, params.customerName, params.settings, params.knowledge);
    const historyLines = params.history
      .slice(-8)
      .map((m) => `${m.sender === 'customer' ? 'العميل' : 'الدعم'}: ${m.text}`)
      .join('\n');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.config.geminiApiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [
          {
            role: 'user',
            parts: [{ text: `${historyLines ? `سياق المحادثة:\n${historyLines}\n\n` : ''}رسالة العميل الحالية: ${params.incomingText}` }],
          },
        ],
        generationConfig: {
          temperature: params.settings.temperature,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return this.parseLLMJson(rawText, `gemini:${model}`, params.settings, params.customerName, params.source);
  }

  private async callOpenAI(
    params: {
      source: MessageSource;
      customerName: string;
      incomingText: string;
      history: MessageRecord[];
      settings: AISettingsRecord;
      knowledge: KnowledgeItem[];
    },
    model: string,
  ): Promise<AIDecision> {
    const systemPrompt = this.buildSystemPrompt(params.source, params.customerName, params.settings, params.knowledge);
    const messages = [
      { role: 'system', content: systemPrompt },
      ...params.history.slice(-8).map((m) => ({
        role: m.sender === 'customer' ? 'user' : 'assistant',
        content: m.text,
      })),
      { role: 'user', content: params.incomingText },
    ];

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: params.settings.temperature,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content || '';
    return this.parseLLMJson(rawText, `openai:${model}`, params.settings, params.customerName, params.source);
  }

  private parseLLMJson(
    rawText: string,
    providerUsed: string,
    settings: AISettingsRecord,
    customerName: string,
    source: MessageSource,
  ): AIDecision {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as {
      reply?: string;
      public_comment_reply?: string;
      should_escalate?: boolean;
      confidence?: number;
      reason?: string;
    };
    const replyText = (parsed.reply || settings.fallback_message).slice(0, settings.max_reply_chars + 120);
    const publicCommentReply =
      source === 'fb_comment'
        ? parsed.public_comment_reply || `أهلاً يا ${this.firstName(customerName)}! بعتنالك كل التفاصيل في الخاص، تحت أمرك.`
        : undefined;

    return {
      replyText,
      publicCommentReply,
      shouldEscalate: Boolean(parsed.should_escalate),
      confidence: typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0.85,
      providerUsed,
      reason: parsed.reason,
    };
  }

  private runMockEgyptian(
    source: MessageSource,
    customerName: string,
    incomingText: string,
    settings: AISettingsRecord,
    knowledge: KnowledgeItem[],
  ): AIDecision {
    const lower = incomingText.toLowerCase();
    const name = this.firstName(customerName);

    const matchedItems = knowledge.filter((item) => {
      if (!item.is_active) return false;
      const keywords = item.keywords
        .split(/[,،]+/)
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      return keywords.some((kw) => lower.includes(kw)) || lower.includes(item.title.toLowerCase());
    });

    if (matchedItems.length > 0) {
      const combined = matchedItems.map((i) => i.content).join(' ');
      return {
        replyText: `أهلاً بيك يا ${name}! ${combined} لو محتاج تحجز أو عندك أي سؤال تاني أنا تحت أمرك.`,
        publicCommentReply: `نورتنا يا ${name}! بعتنالك التفاصيل كاملة في الرسايل الخاصة، تحت أمرك.`,
        shouldEscalate: false,
        confidence: 0.92,
        providerUsed: 'mock-egyptian',
        reason: `تطابق مع قاعدة المعرفة: ${matchedItems.map((m) => m.title).join('، ')}`,
      };
    }

    const greetings = ['السلام', 'اهلا', 'أهلا', 'هاي', 'hello', 'hi', 'مساء', 'صباح', 'ازيك', 'إزيك'];
    if (greetings.some((g) => lower.includes(g))) {
      return {
        replyText: `أهلاً بيك يا ${name}! ${settings.greeting_message}`,
        publicCommentReply: `أهلاً بيك يا ${name}! نورتنا، تواصل معانا على الخاص وتحت أمرك.`,
        shouldEscalate: false,
        confidence: 0.9,
        providerUsed: 'mock-egyptian',
        reason: 'تحية ترحيبية',
      };
    }

    return {
      replyText: settings.fallback_message,
      publicCommentReply: source === 'fb_comment' ? `شكراً لتعليقك يا ${name}! بعتنالك رسالة وهنتابع معاك فوراً.` : undefined,
      shouldEscalate: true,
      confidence: 0.5,
      providerUsed: 'mock-egyptian',
      reason: 'لا يوجد تطابق مباشر في قاعدة المعرفة - وضع تجريبي',
    };
  }

  private parseEscalationKeywords(raw: string): string[] {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }

  private firstName(fullName: string): string {
    const trimmed = fullName.trim();
    if (!trimmed) return 'فندم';
    return trimmed.split(/\s+/)[0];
  }
}
