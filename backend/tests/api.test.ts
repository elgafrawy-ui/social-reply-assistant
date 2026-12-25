import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import type { AppDatabase } from '../src/db.js';

const testConfig: AppConfig = {
  port: 0,
  nodeEnv: 'test',
  dbPath: ':memory:',
  appApiKey: '',
  demoMode: true,
  metaGraphVersion: 'v22.0',
  metaAppSecret: 'test-secret-key',
  metaWebhookVerifyToken: 'verify-xyz-123',
  fbPageId: 'page_12345',
  fbPageName: 'صفحة المتجر التجريبية',
  fbPageAccessToken: '',
  waPhoneNumberId: 'wa_phone_999',
  waBusinessAccountId: 'waba_999',
  waDisplayPhone: '+20 100 000 0000',
  waAccessToken: '',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
};

function signBody(body: string): string {
  return 'sha256=' + crypto.createHmac('sha256', testConfig.metaAppSecret).update(body).digest('hex');
}

describe('Social Reply Assistant Backend', () => {
  let server: Server;
  let db: AppDatabase;
  let baseUrl: string;

  before(async () => {
    const bundle = createApp(testConfig, { seed: true });
    db = bundle.db;
    server = await new Promise<Server>((resolve) => {
      const s = bundle.app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Unexpected server address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(() => {
    server.close();
    db.close();
  });

  it('serves health and seeded dashboard stats', async () => {
    const health = await fetch(`${baseUrl}/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');
    assert.equal(health.demoMode, true);

    const dash = await fetch(`${baseUrl}/api/dashboard`).then((r) => r.json());
    assert.equal(dash.stats.totalConversations, 3);
    assert.equal(dash.channels.length, 2);
  });

  it('verifies Meta webhook GET handshake', async () => {
    const okRes = await fetch(
      `${baseUrl}/webhooks/meta?hub.mode=subscribe&hub.verify_token=verify-xyz-123&hub.challenge=CHALLENGE_99`,
    );
    assert.equal(okRes.status, 200);
    assert.equal(await okRes.text(), 'CHALLENGE_99');

    const badRes = await fetch(
      `${baseUrl}/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=CHALLENGE_99`,
    );
    assert.equal(badRes.status, 403);
  });

  it('rejects invalid HMAC signature on POST /webhooks/meta', async () => {
    const payload = JSON.stringify({ object: 'page', entry: [] });
    const res = await fetch(`${baseUrl}/webhooks/meta`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hub-signature-256': 'sha256=deadbeef',
      },
      body: payload,
    });
    assert.equal(res.status, 401);
  });

  it('processes Facebook comment webhook with public + private AI reply and deduplicates', async () => {
    const payload = JSON.stringify({
      object: 'page',
      entry: [
        {
          id: 'page_12345',
          changes: [
            {
              field: 'feed',
              value: {
                item: 'comment',
                verb: 'add',
                post_id: 'post_1',
                comment_id: 'cmt_test_001',
                from: { id: 'user_777', name: 'محمود طارق' },
                message: 'بكام السعر والشحن للقاهرة؟',
                created_time: Math.floor(Date.now() / 1000),
              },
            },
          ],
        },
      ],
    });

    const res1 = await fetch(`${baseUrl}/webhooks/meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signBody(payload) },
      body: payload,
    });
    assert.equal(res1.status, 200);

    // Duplicate delivery should not duplicate messages
    const res2 = await fetch(`${baseUrl}/webhooks/meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signBody(payload) },
      body: payload,
    });
    assert.equal(res2.status, 200);

    const convs = await fetch(`${baseUrl}/api/conversations?source=fb_comment&search=${encodeURIComponent('محمود طارق')}`).then((r) =>
      r.json(),
    );
    assert.equal(convs.conversations.length, 1);

    const detail = await fetch(`${baseUrl}/api/conversations/${convs.conversations[0].id}`).then((r) => r.json());
    // 1 customer comment + 1 public AI reply + 1 private DM AI reply
    assert.equal(detail.messages.length, 3);
    assert.equal(detail.messages[1].delivery_type, 'comment_public');
    assert.equal(detail.messages[2].delivery_type, 'comment_private');
    assert.match(detail.messages[2].text, /450/);
  });

  it('processes WhatsApp webhook and escalates complaint keywords', async () => {
    const payload = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_999',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'wa_phone_999' },
                contacts: [{ wa_id: '201112223334', profile: { name: 'منى عادل' } }],
                messages: [
                  {
                    from: '201112223334',
                    id: 'wamid.test.001',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    text: { body: 'عندي شكوى في الطلب وعايزة مدير يكلمني' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const res = await fetch(`${baseUrl}/webhooks/meta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': signBody(payload) },
      body: payload,
    });
    assert.equal(res.status, 200);

    const convs = await fetch(`${baseUrl}/api/conversations?source=whatsapp&search=${encodeURIComponent('منى')}`).then((r) =>
      r.json(),
    );
    assert.equal(convs.conversations.length, 1);
    assert.equal(convs.conversations[0].status, 'escalated');
    assert.equal(convs.conversations[0].ai_enabled, 0);
  });

  it('supports knowledge base CRUD, simulation, and manual reply', async () => {
    const created = await fetch(`${baseUrl}/api/knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'طرق الدفع',
        category: 'policy',
        keywords: 'دفع, فيزا, انستاباي, فودافون كاش',
        content: 'متاح الدفع عند الاستلام أو إنستاباي أو فودافون كاش.',
      }),
    }).then((r) => r.json());
    assert.ok(created.item.id);

    const sim = await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'messenger',
        customerName: 'يوسف سامي',
        text: 'هل متاح الدفع بإنستاباي؟',
      }),
    }).then((r) => r.json());
    assert.equal(sim.aiMessages.length, 1);
    assert.match(sim.aiMessages[0].text, /إنستاباي/);

    const manual = await fetch(`${baseUrl}/api/conversations/${sim.conversation.id}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'نعم متاح يا فندم، ابعتلنا الرقم وهنأكد فوراً.' }),
    }).then((r) => r.json());
    assert.equal(manual.message.sender, 'human');

    const del = await fetch(`${baseUrl}/api/knowledge/${created.item.id}`, { method: 'DELETE' }).then((r) => r.json());
    assert.equal(del.deleted, true);
  });
});
