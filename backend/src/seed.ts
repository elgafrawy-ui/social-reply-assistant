import type { AppDatabase } from './db.js';

export function seedDemoData(database: AppDatabase): void {
  const existingKnowledge = database.listKnowledge();
  if (existingKnowledge.length === 0) {
    database.createKnowledge({
      title: 'الأسعار والعروض',
      category: 'pricing',
      keywords: 'سعر, بكام, أسعار, سعره, عرض, خصم, تكلفة, price',
      content: 'الباقة الأساسية سعرها 450 جنيه، والباقة المميزة 750 جنيه، وفي خصم 15% لو طلبت قطعتين أو أكتر.',
    });
    database.createKnowledge({
      title: 'الشحن والتوصيل',
      category: 'shipping',
      keywords: 'شحن, توصيل, مصاريف, محافظات, القاهرة, إسكندرية, delivery, shipping',
      content: 'الشحن داخل القاهرة والجيزة 50 جنيه وخلال 24-48 ساعة، وللمحافظات 75 جنيه وخلال 2-4 أيام عمل. الدفع عند الاستلام متاح.',
    });
    database.createKnowledge({
      title: 'العنوان والمواعيد',
      category: 'location',
      keywords: 'عنوان, مكان, فين, فرع, مواعيد, شغالين, فاتحين, location, hours',
      content: 'فرعنا في مدينة نصر - شارع عباس العقاد، ومتاحين يومياً من 11 الصبح لـ 10 بالليل ما عدا الجمعة من 2 الضهر.',
    });
    database.createKnowledge({
      title: 'الاستبدال والاسترجاع',
      category: 'policy',
      keywords: 'استبدال, استرجاع, ضمان, مرتجع, refund, return',
      content: 'الاستبدال والاسترجاع متاح خلال 14 يوم من الاستلام بشرط يكون المنتج بحالته الأصلية وبفاتورته.',
    });
  }

  const existingConversations = database.listConversations();
  if (existingConversations.length > 0) return;

  const channels = database.getChannels();
  const fb = channels.find((c) => c.type === 'facebook_page')!;
  const wa = channels.find((c) => c.type === 'whatsapp')!;

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  // 1) Facebook Comment conversation
  const c1 = database.findOrCreateConversation({
    channelId: fb.id,
    source: 'fb_comment',
    externalThreadId: 'demo_comment_101',
    externalPostId: 'demo_post_555',
    customerId: 'fb_user_101',
    customerName: 'أحمد محمود',
    timestamp: minsAgo(25),
  });
  database.addMessage({
    conversationId: c1.id,
    externalMessageId: 'demo_msg_101_a',
    sender: 'customer',
    deliveryType: 'comment_public',
    text: 'لو سمحت ده بكام والشحن لإسكندرية كام؟',
    metaStatus: 'received',
    timestamp: minsAgo(25),
    incrementUnread: false,
  });
  database.addMessage({
    conversationId: c1.id,
    externalMessageId: 'demo_msg_101_b',
    sender: 'ai',
    deliveryType: 'comment_public',
    text: 'أهلاً بيك يا أحمد! بعتنالك كل التفاصيل والأسعار في الرسايل الخاصة، تحت أمرك.',
    metaStatus: 'simulated',
    aiConfidence: 0.94,
    aiProviderUsed: 'mock-egyptian',
    timestamp: minsAgo(24),
  });
  database.addMessage({
    conversationId: c1.id,
    externalMessageId: 'demo_msg_101_c',
    sender: 'ai',
    deliveryType: 'comment_private',
    text: 'نورتنا يا أحمد! الباقة الأساسية بـ 450 جنيه والمميزة بـ 750 جنيه (خصم 15% على قطعتين أو أكتر). الشحن لإسكندرية 75 جنيه خلال 2-4 أيام عمل والدفع عند الاستلام.',
    metaStatus: 'simulated',
    aiConfidence: 0.94,
    aiProviderUsed: 'mock-egyptian',
    timestamp: minsAgo(24),
  });

  // 2) WhatsApp conversation
  const c2 = database.findOrCreateConversation({
    channelId: wa.id,
    source: 'whatsapp',
    externalThreadId: '201098765432',
    customerId: '201098765432',
    customerName: 'سارة علي',
    timestamp: minsAgo(12),
  });
  database.addMessage({
    conversationId: c2.id,
    externalMessageId: 'demo_msg_102_a',
    sender: 'customer',
    deliveryType: 'whatsapp',
    text: 'السلام عليكم، عنوان الفرع فين وفاتحين إمتى النهارده؟',
    metaStatus: 'received',
    timestamp: minsAgo(12),
    incrementUnread: true,
  });
  database.addMessage({
    conversationId: c2.id,
    externalMessageId: 'demo_msg_102_b',
    sender: 'ai',
    deliveryType: 'whatsapp',
    text: 'وعليكم السلام يا سارة! فرعنا في مدينة نصر - شارع عباس العقاد، ومتاحين يومياً من 11 الصبح لـ 10 بالليل (والجمعة من 2 الضهر). تنورينا في أي وقت!',
    metaStatus: 'simulated',
    aiConfidence: 0.96,
    aiProviderUsed: 'mock-egyptian',
    timestamp: minsAgo(11),
  });

  // 3) Escalated Messenger conversation
  const c3 = database.findOrCreateConversation({
    channelId: fb.id,
    source: 'messenger',
    externalThreadId: 'demo_msgr_103',
    customerId: 'fb_user_103',
    customerName: 'كريم حسن',
    timestamp: minsAgo(5),
  });
  database.addMessage({
    conversationId: c3.id,
    externalMessageId: 'demo_msg_103_a',
    sender: 'customer',
    deliveryType: 'dm',
    text: 'الأوردر وصلني فيه مشكلة وعايز أعمل استرجاع وأكلم مسؤول',
    metaStatus: 'received',
    timestamp: minsAgo(5),
    incrementUnread: true,
  });
  database.addMessage({
    conversationId: c3.id,
    externalMessageId: 'demo_msg_103_b',
    sender: 'ai',
    deliveryType: 'dm',
    text: 'آسفين جداً يا كريم على أي إزعاج. حوّلت محادثتك حالاً للفريق المختص وهيتواصلوا معاك فوراً لحل المشكلة. (ملحوظة: الاستبدال والاسترجاع متاح خلال 14 يوم.)',
    metaStatus: 'simulated',
    aiConfidence: 0.45,
    aiProviderUsed: 'mock-egyptian',
    timestamp: minsAgo(4),
  });
  database.updateConversation(c3.id, { status: 'escalated', ai_enabled: 0 });

  database.logWebhook('system', 'seed', 'تم تحميل بيانات تجريبية لصفحة فيسبوك وواتساب بيزنس', 'processed');
}
