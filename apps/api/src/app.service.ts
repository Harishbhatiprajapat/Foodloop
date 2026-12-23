import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from './database/database.service';

@Injectable()
export class AppService {
  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
  ) {}

  async getHealthStatus() {
    const dbHealth = await this.databaseService.checkHealth();

    return {
      status: dbHealth.healthy ? 'ok' : 'degraded',
      service: 'FOODLOOP API',
      version: '1.0.0',
      environment: this.configService.get<string>('app.nodeEnv', 'development'),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: {
        status: dbHealth.status,
        healthy: dbHealth.healthy,
        postgresVersion: dbHealth.postgresVersion || null,
        postgisVersion: dbHealth.postgisVersion || null,
        latencyMs: dbHealth.latencyMs || null,
        message: dbHealth.error || (dbHealth.healthy ? 'PostgreSQL & PostGIS operational' : 'Database offline'),
      },
      modules: {
        auth: 'INITIALIZED',
        users: 'INITIALIZED',
        donors: 'INITIALIZED',
        ngos: 'INITIALIZED',
        volunteers: 'INITIALIZED',
        foodListings: 'INITIALIZED',
        matching: 'INITIALIZED',
        reservations: 'INITIALIZED',
        pickups: 'INITIALIZED',
        notifications: 'INITIALIZED',
        impact: 'INITIALIZED',
        admin: 'INITIALIZED',
        database: dbHealth.healthy ? 'CONNECTED' : 'DISCONNECTED',
        websocketGateway: 'READY',
      },
    };
  }
}
