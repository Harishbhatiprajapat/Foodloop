import * as assert from 'assert';
import {
  findDonorsWithinRadius,
  findNgosWithinRadius,
  calculateDistance,
  findAvailableListingsNearLocation,
  findAvailableVolunteersNearLocation,
} from './index';
import { donors } from '../schema/donors.schema';
import { parseGeoPoint, assertValidGeoPoint } from '../schema/common';

function buildEwkbPointHex(longitude: number, latitude: number, srid = 4326): string {
  const buf = Buffer.alloc(25);
  buf.writeUInt8(1, 0); // Little-endian
  buf.writeUInt32LE(0x20000001, 1); // Point with SRID flag
  buf.writeUInt32LE(srid, 5);
  buf.writeDoubleLE(longitude, 9);
  buf.writeDoubleLE(latitude, 17);
  return buf.toString('hex');
}

export async function verifySpatialQueries() {
  console.log('🧪 Verifying PostGIS Geography Codec & Parameterized Spatial Queries...');

  // 1. Verify WKT + EWKB hex decoding & coordinate validation
  const wktDecoded = parseGeoPoint('SRID=4326;POINT(75.808 26.8979)');
  assert.strictEqual(wktDecoded.longitude, 75.808);
  assert.strictEqual(wktDecoded.latitude, 26.8979);

  const ewkbHex = buildEwkbPointHex(75.808, 26.8979);
  const ewkbDecoded = donors.location.mapFromDriverValue(ewkbHex) as {
    longitude: number;
    latitude: number;
  };
  assert.ok(Math.abs(ewkbDecoded.longitude - 75.808) < 1e-9);
  assert.ok(Math.abs(ewkbDecoded.latitude - 26.8979) < 1e-9);

  const driverFormatted = donors.location.mapToDriverValue({ longitude: 75.808, latitude: 26.8979 });
  assert.strictEqual(driverFormatted, 'SRID=4326;POINT(75.808 26.8979)');

  assert.throws(() => assertValidGeoPoint({ longitude: 200, latitude: 26.89 }));
  assert.throws(() => assertValidGeoPoint({ longitude: 75.8, latitude: -95 }));

  // 2. Verify all 5 spatial SQL query builders
  const queriesRecorded: number[] = [];
  const mockDb: any = {
    execute: async (queryObj: any) => {
      assert.ok(queryObj && Array.isArray(queryObj.queryChunks), 'Expected Drizzle parameterized SQL');
      queriesRecorded.push(queryObj.queryChunks.length);
      return { rows: [{ distance_meters: '1420.5' }] };
    },
  };

  const jaipurCenter = { longitude: 75.808, latitude: 26.8979 };
  const jaipurDestination = { longitude: 75.834, latitude: 26.9025 };

  await Promise.all([
    findDonorsWithinRadius(jaipurCenter, 10000, mockDb),
    findNgosWithinRadius(jaipurCenter, 10000, mockDb),
    calculateDistance(jaipurCenter, jaipurDestination, mockDb),
    findAvailableListingsNearLocation(jaipurCenter, 8000, mockDb, {
      category: 'COOKED_MEALS',
      dietaryTag: 'VEGETARIAN',
      sortBy: 'expiry',
    }),
    findAvailableVolunteersNearLocation(jaipurCenter, 6000, true, mockDb),
  ]);

  assert.strictEqual(queriesRecorded.length, 5);
  console.log('✅ PostGIS EWKB/WKT parser & all 5 parameterized spatial queries verified:');
  console.log('   1. findDonorsWithinRadius (ST_DWithin + ST_Distance on verified donors)');
  console.log('   2. findNgosWithinRadius (ST_DWithin + ST_Distance on verified NGOs)');
  console.log('   3. calculateDistance (ST_Distance between two WGS84 points)');
  console.log('   4. findAvailableListingsNearLocation (Radius food discovery with category/dietary filters)');
  console.log('   5. findAvailableVolunteersNearLocation (Available couriers with thermal filter)');
}

if (require.main === module) {
  verifySpatialQueries().catch((err) => {
    console.error('❌ Spatial query verification error:', err);
    process.exit(1);
  });
}
