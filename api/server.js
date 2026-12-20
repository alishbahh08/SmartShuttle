import { connect, indexes } from './db.js';
import { makeApp } from './app.js';
const store = await connect();
await indexes(store.db);
const server = makeApp(store).listen(process.env.PORT || 3000, '0.0.0.0');
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    server.close(async () => {
      await store.client.close();
    });
  });
