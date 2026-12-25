import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import type { ConversationRecord } from '../types';
import { ChannelBadge } from './ChannelBadge';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} س`;
  const diffDay = Math.floor(diffHr / 24);
  return `منذ ${diffDay} ي`;
}

export function ConversationCard({
  conversation,
  onPress,
}: {
  conversation: ConversationRecord;
  onPress: () => void;
}) {
  const escalated = conversation.status === 'escalated';
  const resolved = conversation.status === 'resolved';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        escalated && styles.escalatedCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.topRow}>
        <Text style={styles.time}>{formatRelativeTime(conversation.last_message_at)}</Text>
        <View style={styles.nameWrap}>
          {conversation.unread_count > 0 && (
            <View style={styles.unreadDot}>
              <Text style={styles.unreadText}>{conversation.unread_count}</Text>
            </View>
          )}
          <Text style={styles.name} numberOfLines={1}>
            {conversation.customer_name}
          </Text>
        </View>
      </View>

      <Text style={styles.preview} numberOfLines={2}>
        {conversation.last_message_preview || 'بدون رسائل بعد'}
      </Text>

      <View style={styles.bottomRow}>
        <View style={styles.statusGroup}>
          {escalated && (
            <View style={[styles.pill, { backgroundColor: theme.colors.dangerSoft }]}>
              <Ionicons name="alert-circle" size={12} color={theme.colors.danger} />
              <Text style={[styles.pillText, { color: theme.colors.danger }]}>تحتاج تدخل</Text>
            </View>
          )}
          {resolved && (
            <View style={[styles.pill, { backgroundColor: theme.colors.surfaceMuted }]}>
              <Ionicons name="checkmark-circle" size={12} color={theme.colors.textSecondary} />
              <Text style={[styles.pillText, { color: theme.colors.textSecondary }]}>مغلقة</Text>
            </View>
          )}
          <View
            style={[
              styles.pill,
              { backgroundColor: conversation.ai_enabled ? theme.colors.primarySoft : theme.colors.warningSoft },
            ]}
          >
            <Ionicons
              name={conversation.ai_enabled ? 'sparkles' : 'person'}
              size={11}
              color={conversation.ai_enabled ? theme.colors.primaryDark : theme.colors.warning}
            />
            <Text
              style={[
                styles.pillText,
                { color: conversation.ai_enabled ? theme.colors.primaryDark : theme.colors.warning },
              ]}
            >
              {conversation.ai_enabled ? 'AI شغال' : 'يدوي'}
            </Text>
          </View>
        </View>

        <ChannelBadge source={conversation.source} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 10,
  },
  escalatedCard: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFDFD',
  },
  pressed: {
    opacity: 0.85,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  nameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'flex-end',
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
    textAlign: 'right',
  },
  time: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginRight: 8,
  },
  unreadDot: {
    backgroundColor: theme.colors.primary,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  preview: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    lineHeight: 20,
    textAlign: 'right',
    marginBottom: 10,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.pill,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
