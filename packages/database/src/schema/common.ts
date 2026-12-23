import { customType, timestamp } from 'drizzle-orm/pg-core';

export interface GeoPoint {
  longitude: number;
  latitude: number;
}

/**
 * Validate WGS-84 coordinates before sending to PostGIS.
 */
export function assertValidGeoPoint(value: GeoPoint): void {
  if (
    !value ||
    typeof value.longitude !== 'number' ||
    typeof value.latitude !== 'number' ||
    !Number.isFinite(value.longitude) ||
    !Number.isFinite(value.latitude)
  ) {
    throw new Error('Invalid GeoPoint: longitude and latitude must be finite numbers');
  }
  if (value.longitude < -180 || value.longitude > 180) {
    throw new Error(`Invalid GeoPoint longitude (${value.longitude}): must be between -180 and 180`);
  }
  if (value.latitude < -90 || value.latitude > 90) {
    throw new Error(`Invalid GeoPoint latitude (${value.latitude}): must be between -90 and 90`);
  }
}

/**
 * Parse PostGIS Point value returned by node-postgres:
 * Supports WKT ("POINT(lng lat)"), EWKT ("SRID=4326;POINT(lng lat)"),
 * and PostGIS hex-encoded EWKB ("0101000020E6100000...").
 */
export function parseGeoPoint(value: string | GeoPoint | null | undefined): GeoPoint {
  if (!value) {
    return { longitude: 0, latitude: 0 };
  }
  if (typeof value === 'object' && 'longitude' in value && 'latitude' in value) {
    return value;
  }

  const str = String(value).trim();

  // 1. WKT / EWKT format
  const wktMatches = str.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
  if (wktMatches && wktMatches[1] && wktMatches[2]) {
    return {
      longitude: parseFloat(wktMatches[1]),
      latitude: parseFloat(wktMatches[2]),
    };
  }

  // 2. PostGIS EWKB / WKB hex string (returned by pg for geography columns)
  if (/^[0-9a-fA-F]+$/.test(str) && str.length >= 42) {
    const buf = Buffer.from(str, 'hex');
    const endian = buf.readUInt8(0); // 1 = little-endian (NDR), 0 = big-endian (XDR)
    const isLE = endian === 1;
    const type = isLE ? buf.readUInt32LE(1) : buf.readUInt32BE(1);
    const hasSrid = (type & 0x20000000) !== 0;
    const baseType = type & 0x000000ff;

    if (baseType === 1) {
      const coordOffset = hasSrid ? 9 : 5;
      if (buf.length >= coordOffset + 16) {
        const longitude = isLE ? buf.readDoubleLE(coordOffset) : buf.readDoubleBE(coordOffset);
        const latitude = isLE
          ? buf.readDoubleLE(coordOffset + 8)
          : buf.readDoubleBE(coordOffset + 8);
        return { longitude, latitude };
      }
    }
  }

  return { longitude: 0, latitude: 0 };
}

/**
 * Custom PostGIS geography(Point, 4326) type for Drizzle ORM.
 * Serializes { longitude, latitude } to EWKT SRID=4326;POINT(lng lat)
 * and decodes both EWKB hex and WKT/EWKT from PostgreSQL.
 */
export const geographyPoint = customType<{
  data: GeoPoint;
  driverData: string;
}>({
  dataType() {
    return 'geography(Point, 4326)';
  },
  toDriver(value: GeoPoint): string {
    assertValidGeoPoint(value);
    return `SRID=4326;POINT(${value.longitude} ${value.latitude})`;
  },
  fromDriver(value: string): GeoPoint {
    return parseGeoPoint(value);
  },
});

export const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
};
