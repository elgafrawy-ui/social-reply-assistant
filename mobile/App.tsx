import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api } from './src/api';
import { AISettingsScreen } from './src/screens/AISettingsScreen';
import { ChannelsScreen } from './src/screens/ChannelsScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { InboxScreen, type InboxFilter } from './src/screens/InboxScreen';
import { theme } from './src/theme';
import type {
  AISettingsRecord,
  ChannelRecord,
  ChannelType,
  ConversationRecord,
  DashboardResponse,
  DeliveryType,
  KnowledgeCategory,
  KnowledgeItem,
  MessageRecord,
  MessageSource,
} from './src/types';

type TabKey = 'dashboard' | 'inbox' | 'ai' | 'channels';

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>([]);
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all');
  const [simulateOpen, setSimulateOpen] = useState(false);

  const [selectedConv, setSelectedConv] = useState<ConversationRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);

  const [serverUrl, setServerUrl] = useState('');
  const [apiKey, setApiKey] = useState('');

  const refreshAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [dashRes, convRes, kbRes] = await Promise.all([
        api.getDashboard(),
        api.getConversations(),
        api.getKnowledge(),
      ]);
      setDashboard(dashRes);
      setConversations(convRes.conversations);
      setKnowledge(kbRes.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadConversationThread = useCallback(async (convId: number) => {
    const detail = await api.getConversationDetail(convId);
    setSelectedConv(detail.conversation);
    setMessages(detail.messages);
    if (detail.conversation.unread_count > 0) {
      await api.updateConversation(convId, { unread_count: 0 });
    }
  }, []);

  useEffect(() => {
    (async () => {
      const cfg = await api.loadConfig();
      setServerUrl(cfg.baseUrl);
      setApiKey(cfg.apiKey);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!ready) return;
    refreshAll();
    const timer = setInterval(() => {
      refreshAll(true);
      if (selectedConv) {
        api
          .getConversationDetail(selectedConv.id)
          .then((d) => {
            setSelectedConv(d.conversation);
            setMessages(d.messages);
          })
          .catch(() => {});
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [ready, refreshAll, selectedConv?.id]);

  const handleSaveSettings = async (patch: Partial<AISettingsRecord>) => {
    await api.updateSettings(patch);
    await refreshAll(true);
  };

  const handleSimulate = async (input: { source: MessageSource; customerName: string; text: string }) => {
    const res = await api.simulateIncoming(input);
    await refreshAll(true);
    if (res.conversation) {
      setActiveTab('inbox');
      await loadConversationThread(res.conversation.id);
    }
  };

  const handleSendReply = async (text: string, deliveryType?: DeliveryType) => {
    if (!selectedConv) return;
    await api.sendManualReply(selectedConv.id, text, deliveryType);
    await loadConversationThread(selectedConv.id);
    await refreshAll(true);
  };

  const handleToggleConvAI = async (enabled: boolean) => {
    if (!selectedConv) return;
    const res = await api.updateConversation(selectedConv.id, { ai_enabled: enabled });
    setSelectedConv(res.conversation);
    await refreshAll(true);
  };

  const handleToggleConvResolved = async () => {
    if (!selectedConv) return;
    const nextStatus = selectedConv.status === 'resolved' ? 'open' : 'resolved';
    const res = await api.updateConversation(selectedConv.id, { status: nextStatus });
    setSelectedConv(res.conversation);
    await refreshAll(true);
  };

  const handleCreateKnowledge = async (input: {
    title: string;
    category: KnowledgeCategory;
    keywords: string;
    content: string;
  }) => {
    await api.createKnowledge(input);
    await refreshAll(true);
  };

  const handleToggleKnowledge = async (item: KnowledgeItem) => {
    await api.updateKnowledge(item.id, { is_active: item.is_active === 1 ? 0 : 1 });
    await refreshAll(true);
  };

  const handleDeleteKnowledge = async (id: number) => {
    await api.deleteKnowledge(id);
    await refreshAll(true);
  };

  const handleToggleChannel = async (
    channel: ChannelRecord,
    field: 'is_active' | 'auto_reply_enabled' | 'comment_private_reply_enabled',
  ) => {
    await api.updateChannel(channel.id, { [field]: channel[field] === 1 ? 0 : 1 });
    await refreshAll(true);
  };

  const handleCreateChannel = async (input: {
    type: ChannelType;
    name: string;
    external_id?: string;
    display_handle?: string;
  }) => {
    await api.createChannel(input);
    await refreshAll(true);
  };

  const handleSaveServerConfig = async (url: string, key: string) => {
    await api.saveConfig(url, key);
    setServerUrl(url);
    setApiKey(key);
    await refreshAll();
  };

  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const unreadTotal = dashboard?.stats.unreadTotal ?? 0;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <StatusBar style="dark" />

        {selectedConv ? (
          <ChatScreen
            conversation={selectedConv}
            messages={messages}
            onBack={() => setSelectedConv(null)}
            onSendReply={handleSendReply}
            onToggleAI={handleToggleConvAI}
            onToggleResolved={handleToggleConvResolved}
          />
        ) : (
          <View style={styles.body}>
            {activeTab === 'dashboard' && (
              <DashboardScreen
                data={dashboard}
                loading={loading}
                error={error}
                onRefresh={() => refreshAll()}
                onToggleGlobalAI={(enabled) => handleSaveSettings({ global_auto_reply: enabled ? 1 : 0 })}
                onOpenInbox={(filter) => {
                  if (filter) setInboxFilter(filter);
                  setActiveTab('inbox');
                }}
                onOpenSimulate={() => {
                  setActiveTab('inbox');
                  setSimulateOpen(true);
                }}
              />
            )}

            {activeTab === 'inbox' && (
              <InboxScreen
                conversations={conversations}
                loading={loading}
                filter={inboxFilter}
                onFilterChange={setInboxFilter}
                onRefresh={() => refreshAll()}
                onSelectConversation={(conv) => loadConversationThread(conv.id)}
                simulateOpen={simulateOpen}
                onSetSimulateOpen={setSimulateOpen}
                onSimulate={handleSimulate}
              />
            )}

            {activeTab === 'ai' && (
              <AISettingsScreen
                settings={dashboard?.settings ?? null}
                activeAIProvider={dashboard?.stats.activeAIProvider || 'mock-egyptian'}
                knowledge={knowledge}
                onSaveSettings={handleSaveSettings}
                onCreateKnowledge={handleCreateKnowledge}
                onToggleKnowledge={handleToggleKnowledge}
                onDeleteKnowledge={handleDeleteKnowledge}
              />
            )}

            {activeTab === 'channels' && (
              <ChannelsScreen
                channels={dashboard?.channels ?? []}
                integrations={dashboard?.integrations}
                serverUrl={serverUrl}
                apiKey={apiKey}
                onSaveServerConfig={handleSaveServerConfig}
                onToggleChannel={handleToggleChannel}
                onCreateChannel={handleCreateChannel}
              />
            )}

            {/* Bottom Tab Bar (RTL order: الرئيسية يمين -> القنوات يسار) */}
            <View style={styles.tabBar}>
              <TabButton
                label="القنوات"
                icon="link"
                active={activeTab === 'channels'}
                onPress={() => setActiveTab('channels')}
              />
              <TabButton
                label="الذكاء"
                icon="sparkles"
                active={activeTab === 'ai'}
                onPress={() => setActiveTab('ai')}
              />
              <TabButton
                label="المحادثات"
                icon="chatbubbles"
                active={activeTab === 'inbox'}
                badge={unreadTotal}
                onPress={() => setActiveTab('inbox')}
              />
              <TabButton
                label="الرئيسية"
                icon="home"
                active={activeTab === 'dashboard'}
                onPress={() => setActiveTab('dashboard')}
              />
            </View>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function TabButton({
  label,
  icon,
  active,
  badge,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.tabBtn} onPress={onPress}>
      <View>
        <Ionicons name={icon} size={22} color={active ? theme.colors.primary : theme.colors.textMuted} />
        {badge && badge > 0 ? (
          <View style={styles.tabBadge}>
            <Text style={styles.tabBadgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.surface },
  body: { flex: 1, backgroundColor: theme.colors.bg },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: theme.colors.textMuted },
  tabLabelActive: { color: theme.colors.primary, fontWeight: '800' },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: theme.colors.danger,
    borderRadius: 10,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  tabBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '800' },
});
