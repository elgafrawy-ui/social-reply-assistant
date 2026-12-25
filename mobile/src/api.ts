import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type {
  AISettingsRecord,
  ChannelRecord,
  ChannelType,
  ConversationRecord,
  ConversationStatus,
  DashboardResponse,
  DeliveryType,
  KnowledgeCategory,
  KnowledgeItem,
  MessageRecord,
  MessageSource,
} from './types';

const STORAGE_URL_KEY = '@sra_backend_url';
const STORAGE_API_KEY = '@sra_api_key';

export const DEFAULT_BACKEND_URL = Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';

class ApiClient {
  private baseUrl: string = DEFAULT_BACKEND_URL;
  private apiKey: string = '';

  public async loadConfig(): Promise<{ baseUrl: string; apiKey: string }> {
    const [savedUrl, savedKey] = await Promise.all([
      AsyncStorage.getItem(STORAGE_URL_KEY),
      AsyncStorage.getItem(STORAGE_API_KEY),
    ]);
    if (savedUrl) this.baseUrl = savedUrl.replace(/\/+$/, '');
    if (savedKey) this.apiKey = savedKey;
    return { baseUrl: this.baseUrl, apiKey: this.apiKey };
  }

  public getConfig(): { baseUrl: string; apiKey: string } {
    return { baseUrl: this.baseUrl, apiKey: this.apiKey };
  }

  public async saveConfig(baseUrl: string, apiKey: string): Promise<void> {
    this.baseUrl = baseUrl.trim().replace(/\/+$/, '') || DEFAULT_BACKEND_URL;
    this.apiKey = apiKey.trim();
    await Promise.all([
      AsyncStorage.setItem(STORAGE_URL_KEY, this.baseUrl),
      AsyncStorage.setItem(STORAGE_API_KEY, this.apiKey),
    ]);
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init?.headers as Record<string, string>),
    };
    if (this.apiKey) {
      headers['x-api-key'] = this.apiKey;
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`HTTP ${res.status}: ${body}`);
    }
    return (await res.json()) as T;
  }

  public getDashboard(): Promise<DashboardResponse> {
    return this.request<DashboardResponse>('/api/dashboard');
  }

  public getConversations(params?: {
    source?: MessageSource;
    status?: ConversationStatus;
    search?: string;
  }): Promise<{ conversations: ConversationRecord[] }> {
    const qs = new URLSearchParams();
    if (params?.source) qs.set('source', params.source);
    if (params?.status) qs.set('status', params.status);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ conversations: ConversationRecord[] }>(`/api/conversations${suffix}`);
  }

  public getConversationDetail(id: number): Promise<{ conversation: ConversationRecord; messages: MessageRecord[] }> {
    return this.request<{ conversation: ConversationRecord; messages: MessageRecord[] }>(`/api/conversations/${id}`);
  }

  public updateConversation(
    id: number,
    patch: { status?: ConversationStatus; ai_enabled?: boolean; unread_count?: number },
  ): Promise<{ conversation: ConversationRecord }> {
    return this.request<{ conversation: ConversationRecord }>(`/api/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  public sendManualReply(
    id: number,
    text: string,
    deliveryType?: DeliveryType,
  ): Promise<{ message: MessageRecord; conversation: ConversationRecord }> {
    return this.request<{ message: MessageRecord; conversation: ConversationRecord }>(`/api/conversations/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text, deliveryType }),
    });
  }

  public simulateIncoming(input: {
    source: MessageSource;
    customerName: string;
    text: string;
  }): Promise<{ conversation?: ConversationRecord; aiMessages: MessageRecord[] }> {
    return this.request('/api/simulate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  public getSettings(): Promise<{ settings: AISettingsRecord; activeAIProvider: string }> {
    return this.request('/api/settings');
  }

  public updateSettings(patch: Partial<AISettingsRecord>): Promise<{ settings: AISettingsRecord; activeAIProvider: string }> {
    return this.request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  }

  public getKnowledge(): Promise<{ items: KnowledgeItem[] }> {
    return this.request('/api/knowledge');
  }

  public createKnowledge(input: {
    title: string;
    category: KnowledgeCategory;
    keywords: string;
    content: string;
  }): Promise<{ item: KnowledgeItem }> {
    return this.request('/api/knowledge', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  public updateKnowledge(id: number, patch: Partial<KnowledgeItem>): Promise<{ item: KnowledgeItem }> {
    return this.request(`/api/knowledge/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  }

  public deleteKnowledge(id: number): Promise<{ deleted: boolean }> {
    return this.request(`/api/knowledge/${id}`, { method: 'DELETE' });
  }

  public getChannels(): Promise<{ channels: ChannelRecord[] }> {
    return this.request('/api/channels');
  }

  public createChannel(input: {
    type: ChannelType;
    name: string;
    external_id?: string | null;
    display_handle?: string | null;
  }): Promise<{ channel: ChannelRecord }> {
    return this.request('/api/channels', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  public updateChannel(id: number, patch: Partial<ChannelRecord>): Promise<{ channel: ChannelRecord }> {
    return this.request(`/api/channels/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }
}

export const api = new ApiClient();
