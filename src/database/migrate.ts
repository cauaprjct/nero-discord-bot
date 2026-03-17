import { readFileSync } from 'fs';
import { join } from 'path';
import db from './client';
import logger from '../utils/logger';

async function runMigrations(): Promise<void> {
  try {
    logger.info('Starting database migrations...');

    // Create migrations table if it doesn't exist
    await db.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // Check if schema migration has been run
    const existingMigrations = await db.query<{ name: string }>(
      'SELECT name FROM migrations WHERE name = $1',
      ['01-schema']
    );

    if (existingMigrations.length === 0) {
      logger.info('Running schema migration...');
      const schemaSQL = readFileSync(join(__dirname, '../../database/init/01-schema.sql'), 'utf-8');
      await db.query(schemaSQL);
      await db.query('INSERT INTO migrations (name) VALUES ($1)', ['01-schema']);
      logger.info('Schema migration completed');
    } else {
      logger.info('Schema migration already executed');
    }

    // Store module schema
    const existingStoreMigration = await db.query<{ name: string }>(
      'SELECT name FROM migrations WHERE name = $1',
      ['02-store-schema']
    );

    if (existingStoreMigration.length === 0) {
      logger.info('Running store schema migration...');
      const storeSQL = readFileSync(join(__dirname, '../../database/init/02-store-schema.sql'), 'utf-8');
      await db.query(storeSQL);
      await db.query('INSERT INTO migrations (name) VALUES ($1)', ['02-store-schema']);
      logger.info('Store schema migration completed');
    } else {
      logger.info('Store schema migration already executed');
    }

    // Roblox module schema
    const existingRobloxMigration = await db.query<{ name: string }>(
      'SELECT name FROM migrations WHERE name = $1',
      ['03-roblox-schema']
    );

    if (existingRobloxMigration.length === 0) {
      logger.info('Running roblox schema migration...');
      const robloxSQL = readFileSync(join(__dirname, '../../database/init/03-roblox-schema.sql'), 'utf-8');
      await db.query(robloxSQL);
      await db.query('INSERT INTO migrations (name) VALUES ($1)', ['03-roblox-schema']);
      logger.info('Roblox schema migration completed');
    } else {
      logger.info('Roblox schema migration already executed');
    }

    // Broadcast module schema
    const existingBroadcastMigration = await db.query<{ name: string }>(
      'SELECT name FROM migrations WHERE name = $1',
      ['04-broadcast-schema']
    );

    if (existingBroadcastMigration.length === 0) {
      logger.info('Running broadcast schema migration...');
      const broadcastSQL = readFileSync(join(__dirname, '../../database/init/04-broadcast-schema.sql'), 'utf-8');
      await db.query(broadcastSQL);
      await db.query('INSERT INTO migrations (name) VALUES ($1)', ['04-broadcast-schema']);
      logger.info('Broadcast schema migration completed');
    } else {
      logger.info('Broadcast schema migration already executed');
    }

    // Orgs module schema
    const existingOrgsMigration = await db.query<{ name: string }>(
      'SELECT name FROM migrations WHERE name = $1',
      ['05-orgs-schema']
    );

    if (existingOrgsMigration.length === 0) {
      logger.info('Running orgs schema migration...');
      const orgsSQL = readFileSync(join(__dirname, '../../database/init/05-orgs-schema.sql'), 'utf-8');
      await db.query(orgsSQL);
      await db.query('INSERT INTO migrations (name) VALUES ($1)', ['05-orgs-schema']);
      logger.info('Orgs schema migration completed');
    } else {
      logger.info('Orgs schema migration already executed');
    }

    logger.info('All migrations completed successfully');
  } catch (error) {
    logger.error('Migration failed', { error });
    throw error;
  }
}

// Run migrations if this file is executed directly
if (require.main === module) {
  runMigrations()
    .then(() => {
      logger.info('Migrations finished');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration error', { error });
      process.exit(1);
    });
}

export default runMigrations;
