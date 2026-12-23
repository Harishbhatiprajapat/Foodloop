import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  initDatabase,
  getDatabasePool,
  closeDatabasePool,
  FoodLoopDatabase,
} from '@foodloop/database';
import { Pool } from 'pg';

export interface DatabaseHealthInfo {
  status: 'connected' | 'disconnected';
  healthy: boolean;
  postgresVersion?: string;
  postgisVersion?: string;
  latencyMs?: number;
  error?: string;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool!: Pool;
  private drizzleClient!: FoodLoopDatabase;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const dbUrl = this.configService.get<string>('app.databaseUrl');
    this.drizzleClient = initDatabase(dbUrl);
    this.pool = getDatabasePool(dbUrl);
    this.logger.log('Database client pool initialized via @foodloop/database');
  }

  async onModuleDestroy() {
    await closeDatabasePool();
    this.logger.log('Database connection pool closed');
  }

  get client(): FoodLoopDatabase {
    return this.drizzleClient || initDatabase(this.configService.get<string>('app.databaseUrl'));
  }

  get databasePool(): Pool {
    return this.pool;
  }

  async checkHealth(): Promise<DatabaseHealthInfo> {
    const start = Date.now();
    try {
      // Direct query with 3s timeout
      const client = await this.pool.connect();
      try {
        const pgVerRes = await client.query('SELECT version() AS version;');
        let postgisVersion = 'N/A';
        try {
          const gisRes = await client.query('SELECT PostGIS_Version() AS postgis;');
          postgisVersion = gisRes.rows[0]?.postgis || 'N/A';
        } catch {
          postgisVersion = 'PostGIS extension not enabled on database';
        }

        const latency = Date.now() - start;
        return {
          status: 'connected',
          healthy: true,
          postgresVersion: pgVerRes.rows[0]?.version?.split(' ')[0] + ' ' + (pgVerRes.rows[0]?.version?.split(' ')[1] || ''),
          postgisVersion,
          latencyMs: latency,
        };
      } finally {
        client.release();
      }
    } catch (err: any) {
      this.logger.warn(`Database check failed: ${err.message}`);
      return {
        status: 'disconnected',
        healthy: false,
        error: 'Database service unreachable. Ensure PostgreSQL container is running.',
      };
    }
  }
}
