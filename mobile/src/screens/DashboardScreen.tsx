import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { StatCard } from '../components/StatCard';
import { theme } from '../theme';
import type { DashboardResponse } from '../types';

interface DashboardScreenProps {
  data: DashboardResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onToggleGlobalAI: (enabled: boolean) => void;
  onOpenInbox: (filter?: 'escalated') => void;
  onOpenSimulate: () => void;
}

export function DashboardScreen({
  data,
  loading,
  error,
  onRefresh,
  onToggleGlobalAI,
  onOpenInbox,
  onOpenSimulate,
}: DashboardScreenProps) {
  const stats = data?.stats;
  const globalAI = data?.settings.global_auto_reply === 1;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
    >
      <View style={styles.header}>
        <View style={styles.modeBadge}>
          <View style={[styles.dot, { backgroundColor: stats?.demoMode ? theme.colors.warning : theme.colors.whatsapp }]} />
          <Text style={styles.modeText}>{stats?.demoMode ? 'وضع تجريبي (Demo)' : 'متصل بـ Meta مباشر'}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.greeting}>{data?.settings.business_name || 'المساعد الذكي'}</Text>
          <Text style={styles.subtitle}>متابعة فيسبوك وواتساب لحظة بلحظة</Text>
        </View>
      </View>

      {error && (
        <View style={styles.errorCard}>
          <Ionicons name="cloud-offline" size={18} color={theme.colors.danger} />
          <Text style={styles.errorText}>تعذر الاتصال بالسيرفر: تأكد من عنوان السيرفر في تبويب "القنوات".</Text>
        </View>
      )}

      {/* Master AI switch */}
      <View style={styles.masterCard}>
        <Switch
          value={globalAI}
          onValueChange={onToggleGlobalAI}
          trackColor={{ false: '#CBD5E1', true: '#5EEAD4' }}
          thumbColor={globalAI ? theme.colors.primary : '#F8FAFC'}
        />
        <View style={styles.masterTextWrap}>
          <Text style={styles.masterTitle}>الرد التلقائي بالذكاء الاصطناعي</Text>
          <Text style={styles.masterSub}>
            {globalAI
              ? `شغال الآن (${stats?.activeAIProvider || 'auto'})`
              : 'متوقف مؤقتاً — كل الرسايل بتستناك يدوي'}
          </Text>
        </View>
      </View>

      {/* KPI Grid */}
      <View style={styles.grid}>
        <StatCard
          label="إجمالي المحادثات"
          value={stats?.totalConversations ?? 0}
          icon="chatbubbles"
          accent={theme.colors.primary}
          bg={theme.colors.primarySoft}
        />
        <StatCard
          label="نسبة رد AI"
          value={`${stats?.aiResolutionRate ?? 0}%`}
          icon="sparkles"
          accent={theme.colors.messenger}
          bg={theme.colors.messengerSoft}
        />
        <StatCard
          label="تحتاج تدخل"
          value={stats?.escalatedCount ?? 0}
          icon="alert-circle"
          accent={theme.colors.danger}
          bg={theme.colors.dangerSoft}
        />
        <StatCard
          label="ردود AI المُرسلة"
          value={stats?.aiReplies ?? 0}
          icon="send"
          accent={theme.colors.whatsapp}
          bg={theme.colors.whatsappSoft}
        />
      </View>

      {/* Channel Breakdown */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>توزيع المحادثات حسب القناة</Text>
        <View style={styles.channelRow}>
          <Text style={styles.channelCount}>{stats?.bySource.fb_comment ?? 0}</Text>
          <View style={styles.channelLabelWrap}>
            <Text style={styles.channelLabel}>كومنتات بوستات فيسبوك</Text>
            <Ionicons name="chatbubble-ellipses" size={18} color={theme.colors.facebook} />
          </View>
        </View>
        <View style={styles.channelRow}>
          <Text style={styles.channelCount}>{stats?.bySource.messenger ?? 0}</Text>
          <View style={styles.channelLabelWrap}>
            <Text style={styles.channelLabel}>رسايل فيسبوك ماسنجر</Text>
            <Ionicons name="chatbubbles" size={18} color={theme.colors.messenger} />
          </View>
        </View>
        <View style={[styles.channelRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
          <Text style={styles.channelCount}>{stats?.bySource.whatsapp ?? 0}</Text>
          <View style={styles.channelLabelWrap}>
            <Text style={styles.channelLabel}>رسايل واتساب بيزنس</Text>
            <Ionicons name="logo-whatsapp" size={18} color={theme.colors.whatsapp} />
          </View>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsRow}>
        <Pressable style={styles.secondaryBtn} onPress={() => onOpenInbox('escalated')}>
          <Ionicons name="alert-circle-outline" size={18} color={theme.colors.danger} />
          <Text style={styles.secondaryBtnText}>عرض المصعّدة</Text>
        </Pressable>
        <Pressable style={styles.primaryBtn} onPress={onOpenSimulate}>
          <Ionicons name="flash" size={18} color="#FFF" />
          <Text style={styles.primaryBtnText}>جرّب رسالة/كومنت الآن</Text>
        </Pressable>
      </View>

      {/* Recent Logs */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>آخر الأحداث والـ Webhooks</Text>
        {(data?.recentLogs || []).slice(0, 5).map((log) => (
          <View key={log.id} style={styles.logItem}>
            <Text style={styles.logSource}>{log.source}</Text>
            <Text style={styles.logSummary} numberOfLines={2}>
              {log.summary}
            </Text>
          </View>
        ))}
        {(!data?.recentLogs || data.recentLogs.length === 0) && (
          <Text style={styles.emptyLog}>لا توجد أحداث مسجلة بعد.</Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: theme.spacing.md, paddingBottom: 28 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  modeBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  modeText: { fontSize: 11, fontWeight: '700', color: theme.colors.textSecondary },
  errorCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.dangerSoft,
    borderRadius: theme.radius.md,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { flex: 1, color: theme.colors.danger, fontSize: 12, textAlign: 'right' },
  masterCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  masterTextWrap: { flex: 1, alignItems: 'flex-end', marginLeft: 12 },
  masterTitle: { fontSize: 15, fontWeight: '700', color: theme.colors.text },
  masterSub: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  sectionCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
    textAlign: 'right',
    marginBottom: 10,
  },
  channelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceMuted,
  },
  channelLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  channelLabel: { fontSize: 14, color: theme.colors.text },
  channelCount: { fontSize: 16, fontWeight: '800', color: theme.colors.text },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  primaryBtn: {
    flex: 1.4,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingVertical: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: theme.radius.md,
    paddingVertical: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: { color: theme.colors.danger, fontWeight: '700', fontSize: 13 },
  logItem: {
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceMuted,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  logSource: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primaryDark,
    backgroundColor: theme.colors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  logSummary: { flex: 1, fontSize: 12, color: theme.colors.textSecondary, textAlign: 'right' },
  emptyLog: { fontSize: 12, color: theme.colors.textMuted, textAlign: 'right' },
});
