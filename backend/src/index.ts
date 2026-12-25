import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app } = createApp(config);

app.listen(config.port, '0.0.0.0', () => {
  console.log(`Social Reply Assistant backend running on http://localhost:${config.port}`);
  console.log(`Mode: ${config.demoMode ? 'DEMO / SIMULATION' : 'LIVE META API'}`);
  console.log(`Meta Webhook URL path: /webhooks/meta`);
});
