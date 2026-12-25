import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ChannelBadge } from '../components/ChannelBadge';
import { theme } from '../theme';
import type { ConversationRecord, DeliveryType, MessageRecord } from '../types';

interface ChatScreenProps {
  conversation: ConversationRecord;
  messages: MessageRecord[];
  onBack: () => void;
  onSendReply: (text: string, deliveryType?: DeliveryType) => Promise<void>;
  onToggleAI: (enabled: boolean) => void;
  onToggleResolved: () => void;
}

function getDeliveryLabel(delivery: DeliveryType): string {
  switch (delivery) {
    case 'comment_public':
      return 'رد عام على البوست';
    case 'comment_private':
      return 'رسالة خاصة (DM)';
    case 'whatsapp':
      return 'واتساب';
    case 'dm':
      return 'ماسنجر';
  }
}

export function ChatScreen({
  conversation,
  messages,
  onBack,
  onSendReply,
  onToggleAI,
  onToggleResolved,
}: ChatScreenProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyMode, setReplyMode] = useState<DeliveryType>(
    conversation.source === 'fb_comment' ? 'comment_private' : conversation.source === 'whatsapp' ? 'whatsapp' : 'dm',
  );

  const handleSend = async () => {
    if (!draft.trim() || sending) return;
    setSending(true);
    try {
      await onSendReply(draft.trim(), replyMode);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={10}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerActions}>
          <Pressable
            style={[styles.iconPill, conversation.status === 'resolved' && { backgroundColor: theme.colors.primarySoft }]}
            onPress={onToggleResolved}
          >
            <Ionicons
              name={conversation.status === 'resolved' ? 'refresh' : 'checkmark-done'}
              size={16}
              color={conversation.status === 'resolved' ? theme.colors.primaryDark : theme.colors.textSecondary}
            />
          </Pressable>
          <Pressable
            style={[
              styles.aiTogglePill,
              { backgroundColor: conversation.ai_enabled ? theme.colors.primarySoft : theme.colors.warningSoft },
            ]}
            onPress={() => onToggleAI(conversation.ai_enabled !== 1)}
          >
            <Ionicons
              name={conversation.ai_enabled ? 'sparkles' : 'person'}
              size={13}
              color={conversation.ai_enabled ? theme.colors.primaryDark : theme.colors.warning}
            />
            <Text
              style={[
                styles.aiToggleText,
                { color: conversation.ai_enabled ? theme.colors.primaryDark : theme.colors.warning },
              ]}
            >
              {conversation.ai_enabled ? 'AI مفعل' : 'يدوي'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.headerCenter}>
          <Text style={styles.headerName} numberOfLines={1}>
            {conversation.customer_name}
          </Text>
          <View style={{ marginTop: 3 }}>
            <ChannelBadge source={conversation.source} />
          </View>
        </View>

        <Pressable onPress={onBack} style={styles.backBtn}>
          <Ionicons name="chevron-forward" size={24} color={theme.colors.text} />
        </Pressable>
      </View>

      {conversation.status === 'escalated' && (
        <View style={styles.escalationBanner}>
          <Ionicons name="alert-circle" size={16} color={theme.colors.danger} />
          <Text style={styles.escalationText}>
            المحادثة مصعّدة وتحتاج رد بشري — تم إيقاف الرد التلقائي مؤقتاً لهذه المحادثة.
          </Text>
        </View>
      )}

      {/* Messages */}
      <FlatList
        data={messages}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={styles.messagesList}
        renderItem={({ item }) => {
          const isCustomer = item.sender === 'customer';
          const isAI = item.sender === 'ai';
          return (
            <View style={[styles.bubbleRow, isCustomer ? styles.alignLeft : styles.alignRight]}>
              <View
                style={[
                  styles.bubble,
                  isCustomer && styles.customerBubble,
                  isAI && styles.aiBubble,
                  !isCustomer && !isAI && styles.humanBubble,
                ]}
              >
                <View style={styles.bubbleMetaTop}>
                  <Text style={[styles.senderLabel, !isCustomer && !isAI && { color: '#CCFBF1' }]}>
                    {isCustomer ? 'العميل' : isAI ? '🤖 رد الذكاء الاصطناعي' : 'رد يدوي'}
                  </Text>
                  <Text style={[styles.deliveryTag, !isCustomer && !isAI && { color: '#99F6E4' }]}>
                    {getDeliveryLabel(item.delivery_type)}
                  </Text>
                </View>

                <Text style={[styles.bubbleText, !isCustomer && !isAI && { color: '#FFF' }]}>{item.text}</Text>

                <View style={styles.bubbleMetaBottom}>
                  {item.meta_status === 'simulated' && (
                    <Text style={styles.statusChip}>تجريبي</Text>
                  )}
                  {item.meta_status === 'failed' && (
                    <Text style={[styles.statusChip, { color: theme.colors.danger }]}>فشل الإرسال</Text>
                  )}
                  {item.ai_provider_used && (
                    <Text style={styles.providerLabel}>{item.ai_provider_used}</Text>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />

      {/* Reply Composer */}
      <View style={styles.composerWrap}>
        {conversation.source === 'fb_comment' && (
          <View style={styles.modeRow}>
            <Pressable
              style={[styles.modeChip, replyMode === 'comment_private' && styles.modeChipActive]}
              onPress={() => setReplyMode('comment_private')}
            >
              <Text style={[styles.modeChipText, replyMode === 'comment_private' && styles.modeChipTextActive]}>
                رد في الخاص (DM)
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modeChip, replyMode === 'comment_public' && styles.modeChipActive]}
              onPress={() => setReplyMode('comment_public')}
            >
              <Text style={[styles.modeChipText, replyMode === 'comment_public' && styles.modeChipTextActive]}>
                رد عام على الكومنت
              </Text>
            </Pressable>
          </View>
        )}

        <View style={styles.inputRow}>
          <Pressable style={[styles.sendBtn, !draft.trim() && { opacity: 0.45 }]} onPress={handleSend} disabled={sending}>
            <Ionicons name="send" size={18} color="#FFF" />
          </Pressable>
          <TextInput
            style={styles.textInput}
            placeholder="اكتب ردك اليدوي للعميل..."
            placeholderTextColor={theme.colors.textMuted}
            value={draft}
            onChangeText={setDraft}
            multiline
            textAlign="right"
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  backBtn: { padding: 4 },
  headerCenter: { flex: 1, alignItems: 'flex-end', marginHorizontal: 8 },
  headerName: { fontSize: 16, fontWeight: '800', color: theme.colors.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTogglePill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
  },
  aiToggleText: { fontSize: 11, fontWeight: '700' },
  escalationBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.dangerSoft,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  escalationText: { flex: 1, fontSize: 12, color: theme.colors.danger, textAlign: 'right', fontWeight: '600' },
  messagesList: { padding: theme.spacing.md, paddingBottom: 16 },
  bubbleRow: { marginBottom: 10, width: '100%' },
  alignLeft: { alignItems: 'flex-start' },
  alignRight: { alignItems: 'flex-end' },
  bubble: {
    maxWidth: '86%',
    borderRadius: theme.radius.md,
    padding: 12,
    borderWidth: 1,
  },
  customerBubble: {
    backgroundColor: theme.colors.customerBubble,
    borderColor: theme.colors.border,
  },
  aiBubble: {
    backgroundColor: theme.colors.aiBubble,
    borderColor: '#99F6E4',
  },
  humanBubble: {
    backgroundColor: theme.colors.humanBubble,
    borderColor: theme.colors.primaryDark,
  },
  bubbleMetaTop: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4,
  },
  senderLabel: { fontSize: 11, fontWeight: '700', color: theme.colors.primaryDark },
  deliveryTag: { fontSize: 10, color: theme.colors.textMuted },
  bubbleText: { fontSize: 14, lineHeight: 21, color: theme.colors.text, textAlign: 'right' },
  bubbleMetaBottom: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 8,
    marginTop: 6,
  },
  statusChip: { fontSize: 10, fontWeight: '700', color: theme.colors.warning },
  providerLabel: { fontSize: 10, color: theme.colors.textMuted },
  composerWrap: {
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    padding: 10,
  },
  modeRow: { flexDirection: 'row-reverse', gap: 8, marginBottom: 8 },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  modeChipActive: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  modeChipText: { fontSize: 11, fontWeight: '700', color: theme.colors.textSecondary },
  modeChipTextActive: { color: theme.colors.primaryDark },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  textInput: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: theme.colors.text,
    maxHeight: 100,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
