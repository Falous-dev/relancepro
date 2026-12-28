import cron from 'node-cron';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { createEmailProvider } from './email/provider.js';
import { processDueFollowups } from './services/scheduler.js';

const config = loadConfig();
const db = openDatabase(config.databasePath);
const emailProvider = createEmailProvider(config);

const app = createApp({ db, emailProvider, config });

if (config.workerEnabled) {
  if (cron.validate(config.workerCron)) {
    cron.schedule(config.workerCron, async () => {
      try {
        const result = await processDueFollowups(db, emailProvider, config);
        if (result.processed > 0) {
          console.log('[RelancePro Worker]', JSON.stringify(result));
        }
      } catch (err) {
        console.error('[RelancePro Worker] Erreur:', err);
      }
    });
    console.log(
      `[RelancePro] Worker planifié actif (${config.workerCron}) — provider: ${emailProvider.name}`
    );
  } else {
    console.warn(`[RelancePro] Expression cron invalide : ${config.workerCron}`);
  }
}

app.listen(config.port, () => {
  console.log(
    `[RelancePro] API prête sur http://localhost:${config.port} (${config.nodeEnv})`
  );
});
