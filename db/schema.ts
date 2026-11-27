import {sqliteTable,text,primaryKey} from 'drizzle-orm/sqlite-core';

export const reports=sqliteTable('company_reports',{
 id:text('id').primaryKey(),
 payload:text('payload').notNull(),
 metadata:text('metadata').notNull(),
});
export const research=sqliteTable('research',{
 workspace:text('workspace').notNull(),
 id:text('id').notNull(),
 payload:text('payload').notNull(),
},t=>[primaryKey({columns:[t.workspace,t.id]})]);
export const imports=sqliteTable('workspace_imports',{
 workspace:text('workspace').primaryKey(),
});
export const seeds=sqliteTable('seed_versions',{id:text('id').primaryKey()});
