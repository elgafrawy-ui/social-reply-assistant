export type ChannelType = 'facebook_page' | 'whatsapp';
export type MessageSource = 'fb_comment' | 'messenger' | 'whatsapp';
export type ConversationStatus = 'open' | 'escalated' | 'resolved';
export type MessageSender = 'customer' | 'ai' | 'human';
export type DeliveryType = 'comment_public' | 'comment_private' | 'dm' | 'whatsapp';
export type MetaStatus = 'simulated' | 'sent' | 'failed' | 'received';
export type AIProviderMode = 'auto' | 'gemini' | 'openai' | 'mock';
export type KnowledgeCategory = 'pricing' | 'shipping' | 'location' | 'hours' | 'policy' | 'faq';

export interface ChannelRecord {
  id: number;
  type: ChannelType;
  name: string;
  external_id: string | null;
  display_handle: string | null;
  is_active: number;
  auto_reply_enabled: number;
  comment_private_reply_enabled: number;
  created_at: string;
}

export interface AISettingsRecord {
  id: number;
  business_name: string;
  persona: string;
  language_style: string;
  greeting_message: string;
  fallback_message: string;
  escalation_keywords: string;
  global_auto_reply: number;
  fb_comment_public_reply: number;
  fb_comment_private_reply: number;
  messenger_auto_reply: number;
  whatsapp_auto_reply: number;
  ai_provider: AIProviderMode;
  ai_model: string;
  temperature: number;
  max_reply_chars: number;
  updated_at: string;
}

export interface KnowledgeItem {
  id: number;
  title: string;
  category: KnowledgeCategory;
  keywords: string;
  content: string;
  is_active: number;
  updated_at: string;
}

export interface ConversationRecord {
  id: number;
  channel_id: number;
  source: MessageSource;
  external_thread_id: string;
  external_post_id: string | null;
  customer_id: string;
  customer_name: string;
  status: ConversationStatus;
  ai_enabled: number;
  unread_count: number;
  last_message_preview: string;
  last_message_at: string;
  created_at: string;
  channel_name?: string;
}

export interface MessageRecord {
  id: number;
  conversation_id: number;
  external_message_id: string | null;
  sender: MessageSender;
  delivery_type: DeliveryType;
  text: string;
  meta_status: MetaStatus;
  meta_error: string | null;
  ai_confidence: number | null;
  ai_provider_used: string | null;
  created_at: string;
}

export interface WebhookLogRecord {
  id: number;
  source: string;
  event_type: string;
  summary: string;
  status: 'processed' | 'ignored' | 'error';
  created_at: string;
}

export interface DashboardResponse {
  stats: {
    totalConversations: number;
    openCount: number;
    escalatedCount: number;
    resolvedCount: number;
    unreadTotal: number;
    customerMessages: number;
    aiReplies: number;
    humanReplies: number;
    aiResolutionRate: number;
    bySource: Record<MessageSource, number>;
    demoMode: boolean;
    activeAIProvider: string;
  };
  settings: AISettingsRecord;
  channels: ChannelRecord[];
  recentLogs: WebhookLogRecord[];
  integrations: {
    facebookConfigured: boolean;
    whatsappConfigured: boolean;
    geminiConfigured: boolean;
    openaiConfigured: boolean;
    webhookVerifyTokenSet: boolean;
    webhookSignatureVerification: boolean;
    metaGraphVersion: string;
  };
}
