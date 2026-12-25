import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

export interface AppConfig {
  port: number;
  nodeEnv: string;
  dbPath: string;
  appApiKey: string;
  demoMode: boolean;
  metaGraphVersion: string;
  metaAppSecret: string;
  metaWebhookVerifyToken: string;
  fbPageId: string;
  fbPageName: string;
  fbPageAccessToken: string;
  waPhoneNumberId: string;
  waBusinessAccountId: string;
  waDisplayPhone: string;
  waAccessToken: string;
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
}

export function loadConfig(): AppConfig {
  const fbPageAccessToken = process.env.FB_PAGE_ACCESS_TOKEN?.trim() || '';
  const waAccessToken = process.env.WA_ACCESS_TOKEN?.trim() || '';
  const hasRealMetaTokens = Boolean(fbPageAccessToken || waAccessToken);
  const demoEnv = (process.env.DEMO_MODE || '').trim().toLowerCase();
  const demoMode = demoEnv ? demoEnv !== 'false' && demoEnv !== '0' : !hasRealMetaTokens;

  const rawDbPath = process.env.DB_PATH?.trim() || './data/assistant.sqlite';
  const dbPath = rawDbPath === ':memory:' ? ':memory:' : path.resolve(process.cwd(), rawDbPath);

  return {
    port: Number(process.env.PORT || 4000),
    nodeEnv: process.env.NODE_ENV || 'development',
    dbPath,
    appApiKey: process.env.APP_API_KEY?.trim() || '',
    demoMode,
    metaGraphVersion: process.env.META_GRAPH_API_VERSION?.trim() || 'v22.0',
    metaAppSecret: process.env.META_APP_SECRET?.trim() || '',
    metaWebhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || 'demo-verify-token',
    fbPageId: process.env.FB_PAGE_ID?.trim() || '',
    fbPageName: process.env.FB_PAGE_NAME?.trim() || 'صفحتي على فيسبوك',
    fbPageAccessToken,
    waPhoneNumberId: process.env.WA_PHONE_NUMBER_ID?.trim() || '',
    waBusinessAccountId: process.env.WA_BUSINESS_ACCOUNT_ID?.trim() || '',
    waDisplayPhone: process.env.WA_DISPLAY_PHONE?.trim() || '',
    waAccessToken,
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
    openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  };
}
