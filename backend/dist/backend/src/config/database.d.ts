import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
export declare function getPool(): Pool;
export declare function query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
export declare function getClient(): Promise<PoolClient>;
export declare function withTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T>;
export declare function closePool(): Promise<void>;
export declare function testConnection(): Promise<boolean>;
export declare function runAutoMigrations(): Promise<void>;
