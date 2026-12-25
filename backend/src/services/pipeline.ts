import type { AppDatabase } from '../db.js';
import type { ConversationRecord, DeliveryType, IncomingEventInput, MessageRecord } from '../types.js';
import type { AIEngine } from './ai.js';
import type { RealtimeHub } from './events.js';
import type { MetaGraphClient } from './meta.js';

export interface ProcessedEventResult {
  duplicate?: boolean;
  conversation?: ConversationRecord;
  incomingMessage?: MessageRecord;
  aiMessages: MessageRecord[];
}

export class MessagePipeline {
  constructor(
    private readonly db: AppDatabase,
    private readonly ai: AIEngine,
    private readonly meta: MetaGraphClient,
    private readonly hub: RealtimeHub,
  ) {}

  public async handleIncoming(input: IncomingEventInput): Promise<ProcessedEventResult> {
    if (input.externalMessageId && this.db.hasExternalMessage(input.externalMessageId)) {
      return { duplicate: true, aiMessages: [] };
    }

    const channelType = input.source === 'whatsapp' ? 'whatsapp' : 'facebook_page';
    const channel =
      (input.channelId ? this.db.getChannelById(input.channelId) : undefined) ||
      this.db.getChannelByTypeAndExternalId(channelType, input.externalChannelId);

    if (!channel) {
      this.db.logWebhook(input.source, 'incoming', 'لم يتم العثور على قناة نشطة مطابقة', 'error');
      return { aiMessages: [] };
    }

    const conversation = this.db.findOrCreateConversation({
      channelId: channel.id,
      source: input.source,
      externalThreadId: input.externalThreadId,
      externalPostId: input.externalPostId ?? null,
      customerId: input.customerId,
      customerName: input.customerName || 'عميل جديد',
      timestamp: input.timestamp,
    });

    const incomingDelivery: DeliveryType =
      input.source === 'fb_comment' ? 'comment_public' : input.source === 'whatsapp' ? 'whatsapp' : 'dm';

    const incomingMessage = this.db.addMessage({
      conversationId: conversation.id,
      externalMessageId: input.externalMessageId ?? null,
      sender: 'customer',
      deliveryType: incomingDelivery,
      text: input.text,
      metaStatus: 'received',
      timestamp: input.timestamp,
      incrementUnread: true,
    });

    this.hub.emit('message.created', { conversationId: conversation.id, message: incomingMessage });
    this.hub.emit('conversation.updated', this.db.getConversation(conversation.id));

    const settings = this.db.getAISettings();
    const aiAllowed =
      settings.global_auto_reply === 1 &&
      channel.auto_reply_enabled === 1 &&
      conversation.ai_enabled === 1 &&
      ((input.source === 'fb_comment' && (settings.fb_comment_public_reply === 1 || settings.fb_comment_private_reply === 1)) ||
        (input.source === 'messenger' && settings.messenger_auto_reply === 1) ||
        (input.source === 'whatsapp' && settings.whatsapp_auto_reply === 1));

    const aiMessages: MessageRecord[] = [];

    if (!aiAllowed) {
      this.db.logWebhook(input.source, 'incoming', `وصلت رسالة من ${conversation.customer_name} (الرد التلقائي متوقف)`, 'processed');
      return { conversation: this.db.getConversation(conversation.id), incomingMessage, aiMessages };
    }

    const history = this.db.getMessages(conversation.id, 12);
    const knowledge = this.db.listKnowledge(true);
    const decision = await this.ai.generateReply({
      source: input.source,
      customerName: conversation.customer_name,
      incomingText: input.text,
      history,
      settings,
      knowledge,
    });

    const forceSimulate = Boolean(input.isSimulated);

    if (input.source === 'fb_comment') {
      const commentId = input.externalMessageId || input.externalThreadId;

      if (settings.fb_comment_public_reply === 1 && decision.publicCommentReply) {
        const res = await this.meta.replyToFacebookCommentPublic(commentId, decision.publicCommentReply, forceSimulate);
        const pubMsg = this.db.addMessage({
          conversationId: conversation.id,
          sender: 'ai',
          deliveryType: 'comment_public',
          text: decision.publicCommentReply,
          metaStatus: res.status,
          metaError: res.error ?? null,
          aiConfidence: decision.confidence,
          aiProviderUsed: decision.providerUsed,
        });
        aiMessages.push(pubMsg);
        this.hub.emit('message.created', { conversationId: conversation.id, message: pubMsg });
      }

      if (settings.fb_comment_private_reply === 1 && channel.comment_private_reply_enabled === 1) {
        const res = await this.meta.sendFacebookCommentPrivateReply(
          channel.external_id || '',
          commentId,
          decision.replyText,
          forceSimulate,
        );
        const privMsg = this.db.addMessage({
          conversationId: conversation.id,
          sender: 'ai',
          deliveryType: 'comment_private',
          text: decision.replyText,
          metaStatus: res.status,
          metaError: res.error ?? null,
          aiConfidence: decision.confidence,
          aiProviderUsed: decision.providerUsed,
        });
        aiMessages.push(privMsg);
        this.hub.emit('message.created', { conversationId: conversation.id, message: privMsg });
      }
    } else if (input.source === 'messenger') {
      const res = await this.meta.sendMessengerMessage(conversation.customer_id, decision.replyText, forceSimulate);
      const dmMsg = this.db.addMessage({
        conversationId: conversation.id,
        sender: 'ai',
        deliveryType: 'dm',
        text: decision.replyText,
        metaStatus: res.status,
        metaError: res.error ?? null,
        aiConfidence: decision.confidence,
        aiProviderUsed: decision.providerUsed,
      });
      aiMessages.push(dmMsg);
      this.hub.emit('message.created', { conversationId: conversation.id, message: dmMsg });
    } else if (input.source === 'whatsapp') {
      const res = await this.meta.sendWhatsAppMessage(channel.external_id || '', conversation.customer_id, decision.replyText, forceSimulate);
      const waMsg = this.db.addMessage({
        conversationId: conversation.id,
        sender: 'ai',
        deliveryType: 'whatsapp',
        text: decision.replyText,
        metaStatus: res.status,
        metaError: res.error ?? null,
        aiConfidence: decision.confidence,
        aiProviderUsed: decision.providerUsed,
      });
      aiMessages.push(waMsg);
      this.hub.emit('message.created', { conversationId: conversation.id, message: waMsg });
    }

    if (decision.shouldEscalate) {
      this.db.updateConversation(conversation.id, { status: 'escalated', ai_enabled: 0 });
    } else if (conversation.status === 'resolved') {
      this.db.updateConversation(conversation.id, { status: 'open' });
    }

    const updatedConv = this.db.getConversation(conversation.id);
    this.hub.emit('conversation.updated', updatedConv);

    const logEntry = this.db.logWebhook(
      input.source,
      decision.shouldEscalate ? 'escalated' : 'auto_replied',
      `${conversation.customer_name}: ${decision.shouldEscalate ? 'تم التصعيد لمشرف بشري' : 'تم الرد تلقائياً بالذكاء الاصطناعي'} (${decision.providerUsed})`,
      'processed',
    );
    this.hub.emit('webhook.logged', logEntry);

    return {
      conversation: updatedConv,
      incomingMessage,
      aiMessages,
    };
  }

  public async sendManualReply(conversationId: number, text: string, deliveryTypeOverride?: DeliveryType): Promise<MessageRecord> {
    const conversation = this.db.getConversation(conversationId);
    if (!conversation) {
      throw new Error('Conversation not found');
    }
    const channel = this.db.getChannelById(conversation.channel_id);
    const deliveryType: DeliveryType =
      deliveryTypeOverride ||
      (conversation.source === 'fb_comment' ? 'comment_private' : conversation.source === 'whatsapp' ? 'whatsapp' : 'dm');

    let sendRes;
    if (deliveryType === 'comment_public') {
      sendRes = await this.meta.replyToFacebookCommentPublic(conversation.external_thread_id, text);
    } else if (deliveryType === 'comment_private') {
      sendRes = await this.meta.sendFacebookCommentPrivateReply(channel?.external_id || '', conversation.external_thread_id, text);
    } else if (deliveryType === 'whatsapp') {
      sendRes = await this.meta.sendWhatsAppMessage(channel?.external_id || '', conversation.customer_id, text);
    } else {
      sendRes = await this.meta.sendMessengerMessage(conversation.customer_id, text);
    }

    const msg = this.db.addMessage({
      conversationId,
      sender: 'human',
      deliveryType,
      text,
      metaStatus: sendRes.status,
      metaError: sendRes.error ?? null,
    });

    // Clear unread when human replies
    const updatedConv = this.db.updateConversation(conversationId, { unread_count: 0 });
    this.hub.emit('message.created', { conversationId, message: msg });
    this.hub.emit('conversation.updated', updatedConv);

    return msg;
  }
}
