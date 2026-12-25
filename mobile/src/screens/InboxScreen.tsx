import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ConversationCard } from '../components/ConversationCard';
import { theme } from '../theme';
import type { ConversationRecord, MessageSource } from '../types';

export type InboxFilter = 'all' | MessageSource | 'escalated';

interface InboxScreenProps {
  conversations: ConversationRecord[];
  loading: boolean;
  filter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  onRefresh: () => void;
  onSelectConversation: (conversation: ConversationRecord) => void;
  simulateOpen: boolean;
  onSetSimulateOpen: (open: boolean) => void;
  onSimulate: (input: { source: MessageSource; customerName: string; text: string }) => Promise<void>;
}

const FILTERS: Array<{ id: InboxFilter; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'fb_comment', label: 'كومنتات فيس' },
  { id: 'messenger', label: 'ماسنجر' },
  { id: 'whatsapp', label: 'واتساب' },
  { id: 'escalated', label: 'تحتاج تدخل' },
];

export function InboxScreen({
  conversations,
  loading,
  filter,
  onFilterChange,
  onRefresh,
  onSelectConversation,
  simulateOpen,
  onSetSimulateOpen,
  onSimulate,
}: InboxScreenProps) {
  const [search, setSearch] = useState('');
  const [simSource, setSimSource] = useState<MessageSource>('fb_comment');
  const [simName, setSimName] = useState('مصطفى خالد');
  const [simText, setSimText] = useState('لو سمحت بكام السعر والشحن لإسكندرية؟');
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    return conversations.filter((c) => {
      if (filter === 'escalated' && c.status !== 'escalated') return false;
      if (filter !== 'all' && filter !== 'escalated' && c.source !== filter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return c.customer_name.toLowerCase().includes(q) || c.last_message_preview.toLowerCase().includes(q);
      }
      return true;
    });
  }, [conversations, filter, search]);

  const handleSimulateSubmit = async () => {
    if (!simText.trim()) return;
    setSubmitting(true);
    try {
      await onSimulate({
        source: simSource,
        customerName: simName.trim() || 'عميل تجريبي',
        text: simText.trim(),
      });
      onSetSimulateOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <Pressable style={styles.simBtn} onPress={() => onSetSimulateOpen(true)}>
          <Ionicons name="flash" size={16} color="#FFF" />
          <Text style={styles.simBtnText}>محاكاة</Text>
        </Pressable>
        <Text style={styles.title}>صندوق المحادثات الموحد</Text>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={theme.colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="ابحث باسم العميل أو محتوى الرسالة..."
          placeholderTextColor={theme.colors.textMuted}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar} contentContainerStyle={styles.filterContent}>
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <Pressable
              key={f.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onFilterChange(f.id)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
        renderItem={({ item }) => <ConversationCard conversation={item} onPress={() => onSelectConversation(item)} />}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="chatbubbles-outline" size={44} color={theme.colors.textMuted} />
            <Text style={styles.emptyTitle}>مفيش محادثات مطابقة دلوقتي</Text>
            <Text style={styles.emptySub}>اضغط "محاكاة" عشان تبعت كومنت أو رسالة تجريبية وتشوف رد الذكاء الاصطناعي فوراً.</Text>
          </View>
        }
      />

      {/* Simulate Incoming Event Modal */}
      <Modal visible={simulateOpen} transparent animationType="slide" onRequestClose={() => onSetSimulateOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>محاكاة كومنت أو رسالة واردة</Text>
            <Text style={styles.modalSub}>اختبر ردود الذكاء الاصطناعي قبل الربط الفعلي مع Meta</Text>

            <View style={styles.sourcePicker}>
              {([
                { id: 'fb_comment', label: 'كومنت فيس' },
                { id: 'messenger', label: 'ماسنجر' },
                { id: 'whatsapp', label: 'واتساب' },
              ] as Array<{ id: MessageSource; label: string }>).map((opt) => (
                <Pressable
                  key={opt.id}
                  style={[styles.sourceOpt, simSource === opt.id && styles.sourceOptActive]}
                  onPress={() => setSimSource(opt.id)}
                >
                  <Text style={[styles.sourceOptText, simSource === opt.id && styles.sourceOptTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.inputLabel}>اسم العميل</Text>
            <TextInput
              style={styles.modalInput}
              value={simName}
              onChangeText={setSimName}
              textAlign="right"
            />

            <Text style={styles.inputLabel}>نص الرسالة أو الكومنت</Text>
            <TextInput
              style={[styles.modalInput, { height: 90, textAlignVertical: 'top' }]}
              value={simText}
              onChangeText={setSimText}
              multiline
              textAlign="right"
            />

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => onSetSimulateOpen(false)}>
                <Text style={styles.cancelBtnText}>إلغاء</Text>
              </Pressable>
              <Pressable style={styles.sendSimBtn} onPress={handleSimulateSubmit} disabled={submitting}>
                <Text style={styles.sendSimBtnText}>{submitting ? 'جاري الإرسال...' : 'إرسال وتشغيل AI'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: 10,
  },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.text },
  simBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
  },
  simBtnText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
  searchWrap: {
    marginHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: theme.colors.text },
  filterBar: { maxHeight: 48, marginTop: 10 },
  filterContent: { paddingHorizontal: theme.spacing.md, gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary },
  chipTextActive: { color: '#FFF' },
  listContent: { padding: theme.spacing.md, paddingBottom: 30 },
  emptyBox: { alignItems: 'center', paddingVertical: 54, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.text, marginTop: 12 },
  emptySub: { fontSize: 13, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg,
    padding: theme.spacing.lg,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.text, textAlign: 'right' },
  modalSub: { fontSize: 12, color: theme.colors.textSecondary, textAlign: 'right', marginTop: 4, marginBottom: 14 },
  sourcePicker: { flexDirection: 'row-reverse', gap: 8, marginBottom: 14 },
  sourceOpt: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  sourceOptActive: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  sourceOptText: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary },
  sourceOptTextActive: { color: theme.colors.primaryDark },
  inputLabel: { fontSize: 12, fontWeight: '700', color: theme.colors.text, textAlign: 'right', marginBottom: 6 },
  modalInput: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: theme.colors.text,
    marginBottom: 12,
    backgroundColor: theme.colors.bg,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: theme.colors.textSecondary },
  sendSimBtn: {
    flex: 1.8,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
  },
  sendSimBtnText: { fontSize: 14, fontWeight: '700', color: '#FFF' },
});
