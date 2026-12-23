import { sql } from 'drizzle-orm';
import {
  db,
  verifyDatabaseConnection,
  ensurePostgisExtension,
  closeDatabasePool,
} from './client';
import {
  findDonorsWithinRadius,
  findNgosWithinRadius,
  calculateDistance,
  findAvailableListingsNearLocation,
  findAvailableVolunteersNearLocation,
} from './geo/index';

async function runVerification() {
  console.log('🔍 Verifying PostgreSQL + PostGIS + Drizzle ORM Connection...');

  const health = await verifyDatabaseConnection();
  if (!health.connected) {
    console.error(`❌ Database connection failed: ${health.error}`);
    console.error('   Ensure PostgreSQL with PostGIS is running and DATABASE_URL is configured.');
    process.exitCode = 1;
    await closeDatabasePool();
    return;
  }

  console.log(`✅ Connected to PostgreSQL: ${health.postgresVersion}`);

  await ensurePostgisExtension(db);
  const postgisRes = await db.execute(sql`SELECT PostGIS_Version() AS version;`);
  const gisVer = (postgisRes.rows?.[0] as any)?.version || 'unknown';
  console.log(`✅ PostGIS Extension Enabled: ${gisVer}`);

  const tablesRes = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name;
  `);
  const tableNames = (tablesRes.rows || []).map((r: any) => r.table_name);
  console.log(`✅ Public tables present (${tableNames.length}): ${tableNames.join(', ')}`);

  // Execute live PostGIS query checks against Jaipur coordinates
  const jaipurCenter = { longitude: 75.808, latitude: 26.8979 };
  const jaipurNgo = { longitude: 75.834, latitude: 26.9025 };

  const distanceM = await calculateDistance(jaipurCenter, jaipurNgo, db);
  const nearbyDonors = await findDonorsWithinRadius(jaipurCenter, 15000, db);
  const nearbyNgos = await findNgosWithinRadius(jaipurCenter, 15000, db);
  const nearbyListings = await findAvailableListingsNearLocation(jaipurCenter, 15000, db);
  const nearbyVolunteers = await findAvailableVolunteersNearLocation(jaipurCenter, 15000, false, db);

  console.log('✅ Live PostGIS Geospatial Queries Executed:');
  console.log(`   - Distance (Rambagh -> Adarsh Nagar): ${Math.round(distanceM)} m`);
  console.log(`   - Nearby Donors (15km): ${(nearbyDonors.rows || []).length}`);
  console.log(`   - Nearby NGOs (15km): ${(nearbyNgos.rows || []).length}`);
  console.log(`   - Available Food Listings (15km): ${(nearbyListings.rows || []).length}`);
  console.log(`   - Available Volunteers (15km): ${(nearbyVolunteers.rows || []).length}`);

  await closeDatabasePool();
}

runVerification().catch(async (err) => {
  console.error('❌ Verification failed:', err);
  await closeDatabasePool();
  process.exit(1);
});
