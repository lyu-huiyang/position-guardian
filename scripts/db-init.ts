/** Initialize the SQLite schema. Run: `pnpm db:init`. */
import { getDb } from '@/lib/db';
import { logger } from '@/lib/logger';

getDb();
logger.info('db', `initialized at ${process.env.DATABASE_PATH ?? './data/position-guardian.db'}`);
