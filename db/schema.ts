import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';
export const records = sqliteTable('qala_records', {
  kind: text('kind').notNull(), id: text('id').notNull(), data: text('data').notNull(), revision: integer('revision').notNull().default(0),
}, t => [primaryKey({columns:[t.kind,t.id]})]);
export const sessions = sqliteTable('qala_sessions', {
  tokenHash: text('token_hash').primaryKey(), userId: text('user_id').notNull(), expiresAt: integer('expires_at').notNull(),
});
export const attempts = sqliteTable('qala_login_attempts', {
  key: text('key').primaryKey(), count: integer('count').notNull().default(0), until: integer('until').notNull(),
});
