import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { theme } from '../theme';
import type { AIProviderMode, AISettingsRecord, KnowledgeCategory, KnowledgeItem } from '../types';

interface AISettingsScreenProps {
  settings: AISettingsRecord | null;
  activeAIProvider: string;
  knowledge: KnowledgeItem[];
  onSaveSettings: (patch: Partial<AISettingsRecord>) => Promise<void>;
  onCreateKnowledge: (input: { title: string; category: KnowledgeCategory; keywords: string; content: string }) => Promise<void>;
  onToggleKnowledge: (item: KnowledgeItem) => Promise<void>;
  onDeleteKnowledge: (id: number) => Promise<void>;
}

const CATEGORIES: Array<{ id: KnowledgeCategory; label: string }> = [
  { id: 'pricing', label: 'أسعار' },
  { id: 'shipping', label: 'شحن' },
  { id: 'location', label: 'عنوان' },
  { id: 'hours', label: 'مواعيد' },
  { id: 'policy', label: 'سياسات' },
  { id: 'faq', label: 'أسئلة شائعة' },
];

export function AISettingsScreen({
  settings,
  activeAIProvider,
  knowledge,
  onSaveSettings,
  onCreateKnowledge,
  onToggleKnowledge,
  onDeleteKnowledge,
}: AISettingsScreenProps) {
  const [businessName, setBusinessName] = useState(settings?.business_name || '');
  const [persona, setPersona] = useState(settings?.persona || '');
  const [languageStyle, setLanguageStyle] = useState(settings?.language_style || '');
  const [escalationText, setEscalationText] = useState('');
  const [provider, setProvider] = useState<AIProviderMode>(settings?.ai_provider || 'auto');
  const [saving, setSaving] = useState(false);

  const [kbOpen, setKbOpen] = useState(false);
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState<KnowledgeCategory>('faq');
  const [kbKeywords, setKbKeywords] = useState('');
  const [kbContent, setKbContent] = useState('');

  useEffect(() => {
    if (!settings) return;
    setBusinessName(settings.business_name);
    setPersona(settings.persona);
    setLanguageStyle(settings.language_style);
    setProvider(settings.ai_provider);
    try {
      const parsed = JSON.parse(settings.escalation_keywords);
      setEscalationText(Array.isArray(parsed) ? parsed.join('، ') : '');
    } catch {
      setEscalationText('');
    }
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings({
        business_name: businessName.trim(),
        persona: persona.trim(),
        language_style: languageStyle.trim(),
        escalation_keywords: escalationText,
        ai_provider: provider,
      });
      Alert.alert('تم الحفظ', 'تم تحديث إعدادات الذكاء الاصطناعي بنجاح.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddKb = async () => {
    if (!kbTitle.trim() || !kbContent.trim()) return;
    await onCreateKnowledge({
      title: kbTitle.trim(),
      category: kbCategory,
      keywords: kbKeywords.trim(),
      content: kbContent.trim(),
    });
    setKbTitle('');
    setKbKeywords('');
    setKbContent('');
    setKbOpen(false);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>إعدادات الذكاء الاصطناعي</Text>
      <Text style={styles.pageSub}>المزود النشط الآن: {activeAIProvider || 'mock-egyptian'}</Text>

      {/* Channel Auto-Reply Switches */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>تفعيل الرد التلقائي لكل قناة</Text>
        <SwitchRow
          label="رد عام على كومنتات فيسبوك"
          value={settings?.fb_comment_public_reply === 1}
          onChange={(v) => onSaveSettings({ fb_comment_public_reply: v ? 1 : 0 })}
        />
        <SwitchRow
          label="رد في الخاص على كومنت فيسبوك"
          value={settings?.fb_comment_private_reply === 1}
          onChange={(v) => onSaveSettings({ fb_comment_private_reply: v ? 1 : 0 })}
        />
        <SwitchRow
          label="رد تلقائي على فيسبوك ماسنجر"
          value={settings?.messenger_auto_reply === 1}
          onChange={(v) => onSaveSettings({ messenger_auto_reply: v ? 1 : 0 })}
        />
        <SwitchRow
          label="رد تلقائي على واتساب بيزنس"
          value={settings?.whatsapp_auto_reply === 1}
          onChange={(v) => onSaveSettings({ whatsapp_auto_reply: v ? 1 : 0 })}
          last
        />
      </View>

      {/* Persona & Tone */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>شخصية البوت وأسلوب الكلام</Text>

        <Text style={styles.label}>اسم النشاط / الصفحة</Text>
        <TextInput style={styles.input} value={businessName} onChangeText={setBusinessName} textAlign="right" />

        <Text style={styles.label}>تعليمات الشخصية (System Prompt)</Text>
        <TextInput
          style={[styles.input, { height: 92, textAlignVertical: 'top' }]}
          multiline
          value={persona}
          onChangeText={setPersona}
          textAlign="right"
        />

        <Text style={styles.label}>اللهجة والأسلوب</Text>
        <TextInput
          style={[styles.input, { height: 64, textAlignVertical: 'top' }]}
          multiline
          value={languageStyle}
          onChangeText={setLanguageStyle}
          textAlign="right"
        />

        <Text style={styles.label}>كلمات التصعيد للتحويل لموظف بشري (مفصولة بفاصلة)</Text>
        <TextInput
          style={styles.input}
          value={escalationText}
          onChangeText={setEscalationText}
          textAlign="right"
        />

        <Text style={styles.label}>مزود الذكاء الاصطناعي</Text>
        <View style={styles.providerRow}>
          {([
            { id: 'auto', label: 'تلقائي' },
            { id: 'gemini', label: 'Gemini' },
            { id: 'openai', label: 'OpenAI' },
            { id: 'mock', label: 'تجريبي' },
          ] as Array<{ id: AIProviderMode; label: string }>).map((opt) => (
            <Pressable
              key={opt.id}
              style={[styles.providerChip, provider === opt.id && styles.providerChipActive]}
              onPress={() => setProvider(opt.id)}
            >
              <Text style={[styles.providerText, provider === opt.id && styles.providerTextActive]}>{opt.label}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          <Ionicons name="save-outline" size={18} color="#FFF" />
          <Text style={styles.saveBtnText}>{saving ? 'جاري الحفظ...' : 'حفظ إعدادات الذكاء'}</Text>
        </Pressable>
      </View>

      {/* Knowledge Base */}
      <View style={styles.card}>
        <View style={styles.kbHeader}>
          <Pressable style={styles.addBtn} onPress={() => setKbOpen(true)}>
            <Ionicons name="add" size={16} color="#FFF" />
            <Text style={styles.addBtnText}>إضافة معلومة</Text>
          </Pressable>
          <Text style={styles.cardTitle}>قاعدة المعرفة ({knowledge.length})</Text>
        </View>
        <Text style={styles.kbHint}>المعلومات دي هي اللي الذكاء الاصطناعي بيعتمد عليها عشان يرد بأسعار ومواعيد صحيحة.</Text>

        {knowledge.map((item) => (
          <View key={item.id} style={styles.kbItem}>
            <View style={styles.kbTopRow}>
              <View style={styles.kbActions}>
                <Pressable onPress={() => onDeleteKnowledge(item.id)} style={{ padding: 4 }}>
                  <Ionicons name="trash-outline" size={17} color={theme.colors.danger} />
                </Pressable>
                <Switch
                  value={item.is_active === 1}
                  onValueChange={() => onToggleKnowledge(item)}
                  trackColor={{ false: '#CBD5E1', true: '#5EEAD4' }}
                  thumbColor={item.is_active === 1 ? theme.colors.primary : '#F8FAFC'}
                />
              </View>
              <Text style={styles.kbTitle}>{item.title}</Text>
            </View>
            <Text style={styles.kbContent}>{item.content}</Text>
            {item.keywords ? <Text style={styles.kbKeywords}>الكلمات المفتاحية: {item.keywords}</Text> : null}
          </View>
        ))}
      </View>

      {/* Add Knowledge Modal */}
      <Modal visible={kbOpen} transparent animationType="slide" onRequestClose={() => setKbOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>إضافة بند لقاعدة المعرفة</Text>

            <Text style={styles.label}>العنوان</Text>
            <TextInput style={styles.input} value={kbTitle} onChangeText={setKbTitle} placeholder="مثال: طرق الدفع" textAlign="right" />

            <Text style={styles.label}>التصنيف</Text>
            <View style={styles.catGrid}>
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c.id}
                  style={[styles.providerChip, kbCategory === c.id && styles.providerChipActive]}
                  onPress={() => setKbCategory(c.id)}
                >
                  <Text style={[styles.providerText, kbCategory === c.id && styles.providerTextActive]}>{c.label}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>كلمات مفتاحية (مفصولة بفاصلة)</Text>
            <TextInput
              style={styles.input}
              value={kbKeywords}
              onChangeText={setKbKeywords}
              placeholder="مثال: دفع, فيزا, انستاباي"
              textAlign="right"
            />

            <Text style={styles.label}>الإجابة / المعلومة الدقيقة</Text>
            <TextInput
              style={[styles.input, { height: 85, textAlignVertical: 'top' }]}
              multiline
              value={kbContent}
              onChangeText={setKbContent}
              placeholder="مثال: متاح الدفع عند الاستلام أو إنستاباي أو فودافون كاش."
              textAlign="right"
            />

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setKbOpen(false)}>
                <Text style={styles.cancelText}>إلغاء</Text>
              </Pressable>
              <Pressable style={styles.confirmBtn} onPress={handleAddKb}>
                <Text style={styles.saveBtnText}>حفظ البند</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
  last,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
}) {
  return (
    <View style={[styles.switchRow, last && { borderBottomWidth: 0, paddingBottom: 0 }]}>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#CBD5E1', true: '#5EEAD4' }}
        thumbColor={value ? theme.colors.primary : '#F8FAFC'}
      />
      <Text style={styles.switchLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: theme.spacing.md, paddingBottom: 32 },
  pageTitle: { fontSize: 21, fontWeight: '800', color: theme.colors.text, textAlign: 'right' },
  pageSub: { fontSize: 12, color: theme.colors.textSecondary, textAlign: 'right', marginBottom: 12, marginTop: 2 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: theme.colors.text, textAlign: 'right', marginBottom: 8 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceMuted,
  },
  switchLabel: { fontSize: 13, color: theme.colors.text, flex: 1, textAlign: 'right', marginLeft: 10 },
  label: { fontSize: 12, fontWeight: '700', color: theme.colors.text, textAlign: 'right', marginBottom: 5, marginTop: 6 },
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
  providerRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 4, marginBottom: 12 },
  catGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginTop: 2, marginBottom: 8 },
  providerChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  providerChipActive: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  providerText: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary },
  providerTextActive: { color: theme.colors.primaryDark },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
  },
  saveBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  kbHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  kbHint: { fontSize: 12, color: theme.colors.textSecondary, textAlign: 'right', marginBottom: 10 },
  addBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 3,
  },
  addBtnText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  kbItem: {
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 8,
  },
  kbTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  kbActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kbTitle: { fontSize: 14, fontWeight: '700', color: theme.colors.text },
  kbContent: { fontSize: 12, color: theme.colors.textSecondary, textAlign: 'right', lineHeight: 19 },
  kbKeywords: { fontSize: 11, color: theme.colors.primaryDark, textAlign: 'right', marginTop: 4 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg,
    padding: theme.spacing.lg,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: theme.colors.text, textAlign: 'right', marginBottom: 8 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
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
