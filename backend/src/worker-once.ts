import { loadConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { createEmailProvider } from './email/provider.js';
import { processDueFollowups } from './services/scheduler.js';

async function main() {
  const config = loadConfig();
  const db = openDatabase(config.databasePath);
  const emailProvider = createEmailProvider(config);

  const summary = await processDueFollowups(db, emailProvider, config);
  console.log('[RelancePro worker:once]', JSON.stringify(summary));
  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
