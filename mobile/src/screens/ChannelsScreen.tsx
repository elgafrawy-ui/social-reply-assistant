import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { theme } from '../theme';
import type { ChannelRecord, ChannelType, DashboardResponse } from '../types';

interface ChannelsScreenProps {
  channels: ChannelRecord[];
  integrations?: DashboardResponse['integrations'];
  serverUrl: string;
  apiKey: string;
  onSaveServerConfig: (url: string, key: string) => Promise<void>;
  onToggleChannel: (channel: ChannelRecord, field: 'is_active' | 'auto_reply_enabled' | 'comment_private_reply_enabled') => Promise<void>;
  onCreateChannel: (input: { type: ChannelType; name: string; external_id?: string; display_handle?: string }) => Promise<void>;
}

export function ChannelsScreen({
  channels,
  integrations,
  serverUrl,
  apiKey,
  onSaveServerConfig,
  onToggleChannel,
  onCreateChannel,
}: ChannelsScreenProps) {
  const [urlDraft, setUrlDraft] = useState(serverUrl);
  const [keyDraft, setKeyDraft] = useState(apiKey);

  const [addOpen, setAddOpen] = useState(false);
  const [chType, setChType] = useState<ChannelType>('facebook_page');
  const [chName, setChName] = useState('');
  const [chExternalId, setChExternalId] = useState('');
  const [chHandle, setChHandle] = useState('');

  const handleSaveServer = async () => {
    await onSaveServerConfig(urlDraft, keyDraft);
    Alert.alert('تم التحديث', 'تم حفظ إعدادات الاتصال بالسيرفر.');
  };

  const handleAddChannel = async () => {
    if (!chName.trim()) return;
    await onCreateChannel({
      type: chType,
      name: chName.trim(),
      external_id: chExternalId.trim() || undefined,
      display_handle: chHandle.trim() || undefined,
    });
    setChName('');
    setChExternalId('');
    setChHandle('');
    setAddOpen(false);
  };

  const cleanWebhookBase = urlDraft.replace(/\/+$/, '');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Pressable style={styles.addBtn} onPress={() => setAddOpen(true)}>
          <Ionicons name="add" size={16} color="#FFF" />
          <Text style={styles.addBtnText}>إضافة قناة</Text>
        </Pressable>
        <Text style={styles.pageTitle}>القنوات والربط</Text>
      </View>

      {/* Connected Channels */}
      {channels.map((ch) => {
        const isFb = ch.type === 'facebook_page';
        return (
          <View key={ch.id} style={styles.card}>
            <View style={styles.chHeader}>
              <View style={[styles.iconBox, { backgroundColor: isFb ? theme.colors.facebookSoft : theme.colors.whatsappSoft }]}>
                <Ionicons
                  name={isFb ? 'logo-facebook' : 'logo-whatsapp'}
                  size={22}
                  color={isFb ? theme.colors.facebook : theme.colors.whatsapp}
                />
              </View>
              <View style={styles.chInfo}>
                <Text style={styles.chName}>{ch.name}</Text>
                <Text style={styles.chMeta}>
                  {isFb ? 'صفحة فيسبوك' : 'واتساب بيزنس'} • {ch.display_handle || ch.external_id || 'غير مربوط بعد'}
                </Text>
              </View>
            </View>

            <View style={styles.row}>
              <Switch
                value={ch.auto_reply_enabled === 1}
                onValueChange={() => onToggleChannel(ch, 'auto_reply_enabled')}
                trackColor={{ false: '#CBD5E1', true: '#5EEAD4' }}
                thumbColor={ch.auto_reply_enabled === 1 ? theme.colors.primary : '#F8FAFC'}
              />
              <Text style={styles.rowLabel}>تشغيل الرد التلقائي لهذه القناة</Text>
            </View>

            {isFb && (
              <View style={[styles.row, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                <Switch
                  value={ch.comment_private_reply_enabled === 1}
                  onValueChange={() => onToggleChannel(ch, 'comment_private_reply_enabled')}
                  trackColor={{ false: '#CBD5E1', true: '#5EEAD4' }}
                  thumbColor={ch.comment_private_reply_enabled === 1 ? theme.colors.primary : '#F8FAFC'}
                />
                <Text style={styles.rowLabel}>إرسال رسالة خاصة بعد الكومنت</Text>
              </View>
            )}
          </View>
        );
      })}

      {/* Integration Checklist */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>حالة الربط الرسمي مع Meta و AI</Text>
        <StatusItem label="Facebook Page Access Token" ok={Boolean(integrations?.facebookConfigured)} />
        <StatusItem label="WhatsApp Cloud API Token" ok={Boolean(integrations?.whatsappConfigured)} />
        <StatusItem label="مفتاح Gemini AI" ok={Boolean(integrations?.geminiConfigured)} />
        <StatusItem label="مفتاح OpenAI" ok={Boolean(integrations?.openaiConfigured)} />
        <StatusItem label="حماية توقيع Webhook (HMAC-SHA256)" ok={Boolean(integrations?.webhookSignatureVerification)} />

        <View style={styles.webhookBox}>
          <Text style={styles.webhookLabel}>رابط Webhook في لوحة Meta Developers:</Text>
          <Text selectable style={styles.webhookUrl}>
            {`${cleanWebhookBase}/webhooks/meta`}
          </Text>
          <Text style={styles.webhookHint}>
            ملاحظة: للاستخدام الحقيقي، لازم السيرفر يكون مرفوع على HTTPS عام (أو ngrok أثناء التجربة).
          </Text>
        </View>
      </View>

      {/* Server Config */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>إعدادات السيرفر الخلفي</Text>
        <Text style={styles.label}>عنوان السيرفر (URL)</Text>
        <TextInput
          style={styles.input}
          value={urlDraft}
          onChangeText={setUrlDraft}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="http://192.168.1.10:4000"
        />
        <Text style={styles.label}>مفتاح التطبيق السري APP_API_KEY (اختياري)</Text>
        <TextInput
          style={styles.input}
          value={keyDraft}
          onChangeText={setKeyDraft}
          autoCapitalize="none"
          secureTextEntry
          placeholder="اتركه فارغاً في الوضع المحلي"
        />
        <Pressable style={styles.saveBtn} onPress={handleSaveServer}>
          <Text style={styles.saveBtnText}>حفظ وإعادة الاتصال</Text>
        </Pressable>
      </View>

      {/* Add Channel Modal */}
      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>إضافة صفحة فيسبوك أو رقم واتساب</Text>
            <View style={styles.typeRow}>
              <Pressable
                style={[styles.typeChip, chType === 'facebook_page' && styles.typeChipActive]}
                onPress={() => setChType('facebook_page')}
              >
                <Text style={[styles.typeText, chType === 'facebook_page' && styles.typeTextActive]}>صفحة فيسبوك</Text>
              </Pressable>
              <Pressable
                style={[styles.typeChip, chType === 'whatsapp' && styles.typeChipActive]}
                onPress={() => setChType('whatsapp')}
              >
                <Text style={[styles.typeText, chType === 'whatsapp' && styles.typeTextActive]}>واتساب بيزنس</Text>
              </Pressable>
            </View>

            <Text style={styles.label}>اسم القناة</Text>
            <TextInput style={styles.input} value={chName} onChangeText={setChName} placeholder="مثال: فرع المعادي" textAlign="right" />

            <Text style={styles.label}>{chType === 'facebook_page' ? 'Page ID' : 'Phone Number ID'}</Text>
            <TextInput style={styles.input} value={chExternalId} onChangeText={setChExternalId} autoCapitalize="none" />

            <Text style={styles.label}>{chType === 'facebook_page' ? 'اسم المستخدم / الرابط' : 'رقم الهاتف المعروض'}</Text>
            <TextInput style={styles.input} value={chHandle} onChangeText={setChHandle} placeholder="+20 10..." />

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setAddOpen(false)}>
                <Text style={styles.cancelText}>إلغاء</Text>
              </Pressable>
              <Pressable style={styles.confirmBtn} onPress={handleAddChannel}>
                <Text style={styles.saveBtnText}>إضافة</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function StatusItem({ label, ok }: { label: string; ok: boolean }) {
  return (
    <View style={styles.statusItem}>
      <Text style={[styles.statusBadge, { color: ok ? theme.colors.whatsapp : theme.colors.warning }]}>
        {ok ? 'مُعد ✅' : 'غير مُعد'}
      </Text>
      <Text style={styles.statusLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: theme.spacing.md, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pageTitle: { fontSize: 21, fontWeight: '800', color: theme.colors.text },
  addBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: theme.colors.text, textAlign: 'right', marginBottom: 8 },
  chHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, marginBottom: 8 },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chInfo: { flex: 1, alignItems: 'flex-end' },
  chName: { fontSize: 15, fontWeight: '800', color: theme.colors.text },
  chMeta: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceMuted,
  },
  rowLabel: { fontSize: 13, color: theme.colors.text, flex: 1, textAlign: 'right', marginLeft: 10 },
  statusItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceMuted,
  },
  statusLabel: { fontSize: 12, color: theme.colors.text, textAlign: 'right' },
  statusBadge: { fontSize: 11, fontWeight: '700' },
  webhookBox: {
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radius.sm,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  webhookLabel: { fontSize: 11, fontWeight: '700', color: theme.colors.textSecondary, textAlign: 'right' },
  webhookUrl: { fontSize: 12, fontWeight: '700', color: theme.colors.primaryDark, marginTop: 4, textAlign: 'left' },
  webhookHint: { fontSize: 11, color: theme.colors.textMuted, textAlign: 'right', marginTop: 5, lineHeight: 16 },
  label: { fontSize: 12, fontWeight: '700', color: theme.colors.text, textAlign: 'right', marginTop: 8, marginBottom: 4 },
  input: {
    backgroundColor: theme.colors.bg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: theme.colors.text,
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  saveBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg,
    padding: theme.spacing.lg,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: theme.colors.text, textAlign: 'right', marginBottom: 10 },
  typeRow: { flexDirection: 'row-reverse', gap: 8, marginBottom: 8 },
  typeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  typeChipActive: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  typeText: { fontSize: 13, fontWeight: '700', color: theme.colors.textSecondary },
  typeTextActive: { color: theme.colors.primaryDark },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '700', color: theme.colors.textSecondary },
  confirmBtn: { flex: 1.6, paddingVertical: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.primary, alignItems: 'center' },
});
