import { getDatabase } from '@netlify/database';
import { createHandler } from '../../lib/chat-api.mjs';
import { createDatabaseStore } from './database-store.mjs';

const handler = createHandler(createDatabaseStore(getDatabase()));

export default handler;
export const config = { path: '/api/*' };
