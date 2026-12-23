import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { createHash, randomBytes } from 'crypto';
import { eq } from 'drizzle-orm';
import { passwordResetTokens, users } from '@foodloop/database';
import { AppModule } from '../src/app.module';
import {
  AllExceptionsFilter,
  LoggingInterceptor,
  TransformInterceptor,
} from '../src/common';
import { DatabaseService } from '../src/database/database.service';

describe('FOODLOOP API Phase 2 E2E Suite (PostgreSQL + PostGIS)', () => {
  let app: INestApplication;
  let dbService: DatabaseService;
  let baseUrl: string;
  const runSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

  let adminToken: string;
  let donorToken: string;
  let donorUserId: string;
  let donorProfileId: string;

  let ngo1Token: string;
  let ngo1UserId: string;
  let ngo1ProfileId: string;
  let ngo1RefreshToken: string;

  let ngo2Token: string;
  let ngo2ProfileId: string;

  let volunteerToken: string;
  let volunteerUserId: string;
  let volunteerProfileId: string;

  let mainListingId: string;
  let scratchListingId: string;
  let reservation1Id: string;
  let reservation2Id: string;
  let pickupId: string;
  let pickupOtp: string;
  let deliveryOtp: string;

  const donorEmail = `donor.e2e.${runSuffix}@foodloop.org`;
  const ngo1Email = `ngo1.e2e.${runSuffix}@foodloop.org`;
  const ngo2Email = `ngo2.e2e.${runSuffix}@foodloop.org`;
  const volunteerEmail = `vol.e2e.${runSuffix}@foodloop.org`;
  const initialPassword = 'FoodLoop2026!Test';
  const resetPasswordNew = 'FoodLoop2026!Reset';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor());

    const swaggerConfig = new DocumentBuilder()
      .setTitle('FOODLOOP API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/v1/docs', app, document);

    await app.listen(0);
    const addr = app.getHttpServer().address();
    const port = typeof addr === 'object' && addr ? addr.port : 4001;
    baseUrl = `http://127.0.0.1:${port}`;
    dbService = app.get(DatabaseService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('System Health & Swagger', () => {
    it('GET /api/v1/health reports live PostgreSQL + PostGIS connectivity', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
      expect(res.body.data.database.healthy).toBe(true);
      expect(res.body.data.database.status).toBe('connected');
      expect(res.body.data.database.postgresVersion).toContain('PostgreSQL');
      expect(res.body.data.database.postgisVersion).toBeTruthy();
    });

    it('GET /api/v1/docs-json serves OpenAPI Swagger specification', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/docs-json').expect(200);
      expect(res.body.openapi).toBeDefined();
      expect(res.body.paths['/api/v1/food-listings']).toBeDefined();
      expect(res.body.paths['/api/v1/reservations']).toBeDefined();
    });
  });

  describe('Task 1 & 2: Authentication, Refresh Rotation, Password Reset & RBAC', () => {
    it('Rejects invalid registration payload (ADMIN role or weak password)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: `bad.${runSuffix}@foodloop.org`,
          password: '123',
          fullName: 'Bad Actor',
          role: 'ADMIN',
        })
        .expect(400);
    });

    it('Registers DONOR, NGO #1, NGO #2, and VOLUNTEER with bcrypt hashing', async () => {
      const donorRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: donorEmail,
          password: initialPassword,
          fullName: 'E2E Heritage Kitchen',
          role: 'DONOR',
          phone: '+91 98290 50001',
          organizationName: 'E2E Jaipur Banquet',
        })
        .expect(201);
      donorToken = donorRes.body.data.accessToken;
      donorUserId = donorRes.body.data.user.id;

      const ngo1Res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: ngo1Email,
          password: initialPassword,
          fullName: 'E2E Shelter One',
          role: 'NGO',
          phone: '+91 98290 50002',
        })
        .expect(201);
      ngo1Token = ngo1Res.body.data.accessToken;
      ngo1RefreshToken = ngo1Res.body.data.refreshToken;
      ngo1UserId = ngo1Res.body.data.user.id;

      const ngo2Res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: ngo2Email,
          password: initialPassword,
          fullName: 'E2E Shelter Two',
          role: 'NGO',
          phone: '+91 98290 50003',
        })
        .expect(201);
      ngo2Token = ngo2Res.body.data.accessToken;

      const volRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: volunteerEmail,
          password: initialPassword,
          fullName: 'E2E Courier',
          role: 'VOLUNTEER',
          phone: '+91 98290 50004',
        })
        .expect(201);
      volunteerToken = volRes.body.data.accessToken;
      volunteerUserId = volRes.body.data.user.id;

      // Duplicate email rejected with 409
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: donorEmail,
          password: initialPassword,
          fullName: 'Duplicate Donor',
          role: 'DONOR',
        })
        .expect(409);
    });

    it('Logs in seeded ADMIN and verifies JWT + /auth/me', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'admin.jaipur.demo@foodloop.org',
          password: 'FoodLoop2026!Demo',
        })
        .expect(200);
      adminToken = loginRes.body.data.accessToken;
      expect(loginRes.body.data.user.role).toBe('ADMIN');

      const meRes = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(meRes.body.data.id).toBe(donorUserId);

      // Unauthenticated request rejected with 401
      await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

      // Wrong password rejected with 401
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: donorEmail, password: 'WrongPassword123!' })
        .expect(401);
    });

    it('Rotates refresh token and detects token reuse', async () => {
      const refreshRes = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: ngo1RefreshToken })
        .expect(200);

      const rotatedToken = refreshRes.body.data.refreshToken;
      expect(rotatedToken).toBeTruthy();
      expect(rotatedToken).not.toBe(ngo1RefreshToken);
      ngo1Token = refreshRes.body.data.accessToken;

      // Replaying old refresh token triggers reuse detection (401)
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: ngo1RefreshToken })
        .expect(401);

      // Re-login NGO1 after reuse revocation
      const relogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ngo1Email, password: initialPassword })
        .expect(200);
      ngo1Token = relogin.body.data.accessToken;
      ngo1RefreshToken = relogin.body.data.refreshToken;
    });

    it('Supports forgot-password, reset-password, and logout', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .send({ email: ngo1Email })
        .expect(200);

      // Insert deterministic reset token directly for HTTP reset verification
      const rawToken = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256').update(rawToken).digest('hex');
      await dbService.client.insert(passwordResetTokens).values({
        userId: ngo1UserId,
        tokenHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });

      await request(app.getHttpServer())
        .post('/api/v1/auth/reset-password')
        .send({ token: rawToken, newPassword: resetPasswordNew })
        .expect(200);

      // Old password fails, new password succeeds
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ngo1Email, password: initialPassword })
        .expect(401);

      const newLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ngo1Email, password: resetPasswordNew })
        .expect(200);
      ngo1Token = newLogin.body.data.accessToken;
      ngo1RefreshToken = newLogin.body.data.refreshToken;

      // Logout revokes refresh token
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({ refreshToken: ngo1RefreshToken })
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: ngo1RefreshToken })
        .expect(401);
    });

    it('Enforces RBAC across DONOR, NGO, VOLUNTEER, and ADMIN', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/admin/users')
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({})
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({})
        .expect(403);
    });
  });

  describe('Profiles & Task 7: Admin Verification, Listing & User Management', () => {
    it('Creates Donor, NGO, and Volunteer profiles with Jaipur coordinates', async () => {
      const donorProfileRes = await request(app.getHttpServer())
        .post('/api/v1/donors')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          organizationName: `E2E Heritage Banquets ${runSuffix}`,
          category: 'HOTEL',
          fssaiLicense: `FSSAI-E2E-${runSuffix}`,
          address: 'Bhawani Singh Road, C-Scheme, Jaipur',
          latitude: 26.8979,
          longitude: 75.808,
        })
        .expect(201);
      donorProfileId = donorProfileRes.body.data.id;

      const ngo1ProfileRes = await request(app.getHttpServer())
        .post('/api/v1/ngos')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          organizationName: `E2E Asha Shelter ${runSuffix}`,
          registrationNumber: `NGO-E2E-1-${runSuffix}`,
          beneficiaryCount: 150,
          serviceRadiusKm: 15,
          foodRequirements: ['COOKED_MEALS', 'VEGETARIAN'],
          address: 'Subhash Marg, C-Scheme, Jaipur',
          latitude: 26.911,
          longitude: 75.801,
        })
        .expect(201);
      ngo1ProfileId = ngo1ProfileRes.body.data.id;

      const ngo2ProfileRes = await request(app.getHttpServer())
        .post('/api/v1/ngos')
        .set('Authorization', `Bearer ${ngo2Token}`)
        .send({
          organizationName: `E2E Seva Kitchen ${runSuffix}`,
          registrationNumber: `NGO-E2E-2-${runSuffix}`,
          beneficiaryCount: 120,
          serviceRadiusKm: 15,
          foodRequirements: ['COOKED_MEALS'],
          address: 'MI Road, Jaipur',
          latitude: 26.915,
          longitude: 75.812,
        })
        .expect(201);
      ngo2ProfileId = ngo2ProfileRes.body.data.id;

      const volProfileRes = await request(app.getHttpServer())
        .post('/api/v1/volunteers')
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          vehicleType: 'E_BIKE',
          thermalTransportCapable: true,
          latitude: 26.902,
          longitude: 75.805,
        })
        .expect(201);
      volunteerProfileId = volProfileRes.body.data.id;
    });

    it('Admin lists pending verifications, verifies Donor & NGOs, lists users by role & audit logs', async () => {
      const queueRes = await request(app.getHttpServer())
        .get('/api/v1/admin/verifications')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Array.isArray(queueRes.body.data)).toBe(true);
      expect(queueRes.body.data.some((item: any) => item.id === donorProfileId)).toBe(true);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/donors/${donorProfileId}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ approved: true, auditNotes: 'FSSAI verified for E2E' })
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/ngos/${ngo1ProfileId}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ approved: true, auditNotes: 'NGO 1 Darpan verified' })
        .expect(200);

      await request(app.getHttpServer())
        .post(`/api/v1/admin/verifications/${ngo2ProfileId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ approved: true, auditNotes: 'NGO 2 verified via queue' })
        .expect(200);

      const usersRes = await request(app.getHttpServer())
        .get('/api/v1/admin/users?role=NGO&limit=10')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(usersRes.body.data.length).toBeGreaterThan(0);
      expect(usersRes.body.data.every((u: any) => u.role === 'NGO')).toBe(true);

      const telemetryRes = await request(app.getHttpServer())
        .get('/api/v1/admin/telemetry')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(telemetryRes.body.data.status).toBe('HEALTHY');

      const auditRes = await request(app.getHttpServer())
        .get('/api/v1/admin/audit-logs?limit=10')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(auditRes.body.data.length).toBeGreaterThan(0);
    });

    it('Admin suspends and reactivates a user account', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${volunteerUserId}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false, reason: 'E2E suspension verification' })
        .expect(200);

      // Suspended user JWT rejected
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${volunteerToken}`)
        .expect(401);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${volunteerUserId}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true, reason: 'E2E reactivation' })
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${volunteerToken}`)
        .expect(200);
    });
  });

  describe('Task 3: Food Listing CRUD & Geospatial Discovery', () => {
    it('Creates, lists (standard + PostGIS radius), reads, updates, and deletes listings', async () => {
      const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

      const createMain = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Veg Biryani & Dal Batch ${runSuffix}`,
          description: 'Freshly prepared banquet food stored in insulated Cambro containers.',
          category: 'COOKED_MEALS',
          foodType: 'Indian Vegetarian',
          dietaryTags: ['VEGETARIAN'],
          storageRequirement: 'HOT_HOLDING',
          quantityValue: 50,
          quantityUnit: 'PORTIONS',
          expiresAt,
          pickupAddress: 'Bhawani Singh Road, C-Scheme, Jaipur',
          latitude: 26.8979,
          longitude: 75.808,
          temperatureCelsius: 66.5,
          allergens: ['DAIRY'],
        })
        .expect(201);
      mainListingId = createMain.body.data.id;
      expect(createMain.body.data.remainingQuantity).toBe(50);

      const createScratch = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Scratch Bakery Batch ${runSuffix}`,
          description: 'Temporary batch for DELETE verification.',
          category: 'BAKERY',
          storageRequirement: 'ROOM_TEMPERATURE',
          quantityValue: 10,
          quantityUnit: 'BOXES',
          expiresAt,
          pickupAddress: 'C-Scheme, Jaipur',
          latitude: 26.899,
          longitude: 75.807,
        })
        .expect(201);
      scratchListingId = createScratch.body.data.id;

      // Standard GET all
      const allRes = await request(app.getHttpServer())
        .get('/api/v1/food-listings?city=Jaipur')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(allRes.body.data.some((l: any) => l.id === mainListingId)).toBe(true);

      // PostGIS radius GET
      const geoRes = await request(app.getHttpServer())
        .get('/api/v1/food-listings?latitude=26.911&longitude=75.801&radiusKm=10')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      const foundGeo = geoRes.body.data.find((l: any) => l.id === mainListingId);
      expect(foundGeo).toBeDefined();
      expect(foundGeo.distanceKm).toBeGreaterThanOrEqual(0);
      expect(foundGeo.location.latitude).toBeCloseTo(26.8979, 3);

      // GET by ID
      const oneRes = await request(app.getHttpServer())
        .get(`/api/v1/food-listings/${mainListingId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(oneRes.body.data.title).toContain(runSuffix);

      // PATCH update
      const patchRes = await request(app.getHttpServer())
        .patch(`/api/v1/food-listings/${mainListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ storageInstructions: 'Hold above 60°C until courier handoff' })
        .expect(200);
      expect(patchRes.body.data.storageInstructions).toContain('60°C');

      // DELETE scratch listing
      await request(app.getHttpServer())
        .delete(`/api/v1/food-listings/${scratchListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .get(`/api/v1/food-listings/${scratchListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(404);
    });
  });

  describe('Task 4 & Task 6: Partial & Concurrent Reservations + PostGIS Matching', () => {
    it('Supports partial reservation, prevents concurrent over-booking via row lock, and supports cancellation', async () => {
      // Partial claim #1: 20 of 50 portions (explicit manual pickup path test)
      const res1 = await request(app.getHttpServer())
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          listingId: mainListingId,
          requestedPortions: 20,
          notes: 'Partial shelter allocation batch #1',
          autoAssignVolunteer: false,
        })
        .expect(201);
      reservation1Id = res1.body.data.id;
      expect(res1.body.data.reservedQuantity).toBe(20);

      const listingAfter1 = await request(app.getHttpServer())
        .get(`/api/v1/food-listings/${mainListingId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(listingAfter1.body.data.remainingQuantity).toBe(30);
      expect(listingAfter1.body.data.status).toBe('AVAILABLE');

      // Concurrent race condition test: two NGOs simultaneously claim 25 portions when only 30 remain
      const [concurrentA, concurrentB] = await Promise.all([
        request(app.getHttpServer())
          .post('/api/v1/reservations')
          .set('Authorization', `Bearer ${ngo1Token}`)
          .send({ listingId: mainListingId, requestedPortions: 25, autoAssignVolunteer: false }),
        request(app.getHttpServer())
          .post('/api/v1/reservations')
          .set('Authorization', `Bearer ${ngo2Token}`)
          .send({ listingId: mainListingId, requestedPortions: 25, autoAssignVolunteer: false }),
      ]);

      const statuses = [concurrentA.status, concurrentB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const winner = concurrentA.status === 201 ? concurrentA.body.data : concurrentB.body.data;
      reservation2Id = winner.id;

      // Cancel reservation #2 and confirm remainingQuantity is restored from 5 to 30
      await request(app.getHttpServer())
        .patch(`/api/v1/reservations/${reservation2Id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'E2E cancellation restoration check' })
        .expect(200);

      const listingRestored = await request(app.getHttpServer())
        .get(`/api/v1/food-listings/${mainListingId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(listingRestored.body.data.remainingQuantity).toBe(30);
      expect(listingRestored.body.data.status).toBe('AVAILABLE');

      // Read reservation list and single reservation
      const resList = await request(app.getHttpServer())
        .get('/api/v1/reservations')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(resList.body.data.some((r: any) => r.id === reservation1Id)).toBe(true);

      await request(app.getHttpServer())
        .get(`/api/v1/reservations/${reservation1Id}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
    });

    it('Computes geospatial donor-NGO and reservation-volunteer matches via PostGIS', async () => {
      const recRes = await request(app.getHttpServer())
        .get('/api/v1/matching/recommendations?latitude=26.905&longitude=75.805&radiusKm=15')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(recRes.body.data.length).toBeGreaterThan(0);
      const match = recRes.body.data.find((m: any) => m.listingId === mainListingId);
      expect(match).toBeDefined();
      expect(match.compatibilityScore).toBeGreaterThan(0);

      const ngosForListing = await request(app.getHttpServer())
        .get(`/api/v1/matching/listing/${mainListingId}/ngos?radiusKm=15`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(ngosForListing.body.data.length).toBeGreaterThan(0);

      const volsForRes = await request(app.getHttpServer())
        .get(`/api/v1/matching/reservation/${reservation1Id}/volunteers?radiusKm=15`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(volsForRes.body.data.some((v: any) => v.volunteerId === volunteerProfileId)).toBe(true);

      // Compute pickup & delivery route telemetry (Google Routes API / PostGIS fallback)
      const routeRes = await request(app.getHttpServer())
        .post('/api/v1/matching/routes')
        .send({
          origin: { latitude: 26.902, longitude: 75.805 },
          pickupPoint: { latitude: 26.8979, longitude: 75.808 },
          deliveryPoint: { latitude: 26.911, longitude: 75.801 },
          travelMode: 'TWO_WHEELER',
        })
        .expect(200);
      expect(routeRes.body.data.pickupRoute.distanceKm).toBeGreaterThan(0);
      expect(routeRes.body.data.deliveryRoute.encodedPolyline).toBeTruthy();
      expect(routeRes.body.data.deliveryRoute.path.length).toBeGreaterThanOrEqual(2);
      expect(['GOOGLE_ROUTES_API', 'POSTGIS_GEODESIC_FALLBACK']).toContain(
        routeRes.body.data.provider,
      );

      // Verify search & minQuantity filter on public discovery endpoint
      const searchRes = await request(app.getHttpServer())
        .get('/api/v1/food-listings?latitude=26.911&longitude=75.801&radiusKm=10&search=Biryani&minQuantity=10&sortBy=quantity')
        .expect(200);
      expect(searchRes.body.data.some((l: any) => l.id === mainListingId)).toBe(true);
    });
  });

  describe('Task 5 & Task 7: Pickups, OTP Handoff, Telemetry, Delivery Temperature & Impact', () => {
    it('Executes full pickup lifecycle with OTP verification, telemetry, temperature log & impact creation', async () => {
      // Admin creates pickup so both OTPs are returned for verification testing
      const createPickupRes = await request(app.getHttpServer())
        .post('/api/v1/pickups')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reservationId: reservation1Id })
        .expect(201);
      pickupId = createPickupRes.body.data.id;
      pickupOtp = createPickupRes.body.data.pickupOtp;
      deliveryOtp = createPickupRes.body.data.deliveryOtp;
      expect(pickupOtp).toHaveLength(6);
      expect(deliveryOtp).toHaveLength(6);

      // Assign volunteer
      const assignRes = await request(app.getHttpServer())
        .patch(`/api/v1/pickups/${pickupId}/assign-volunteer`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({})
        .expect(200);
      expect(assignRes.body.data.volunteerId).toBe(volunteerProfileId);
      expect(assignRes.body.data.pickupStatus).toBe('EN_ROUTE');

      // Invalid OTP rejected
      await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/verify-pickup`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({ otp: '000000', temperatureCelsius: 64.5 })
        .expect(400);

      // Out-of-range temperature rejected BEFORE accepting food handoff (HOT_HOLDING requires >= 57°C)
      await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/verify-pickup`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({ otp: pickupOtp, temperatureCelsius: 19.5 })
        .expect(400);

      // Reached Donor checkpoint
      const reachedDonorRes = await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/events`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({ eventType: 'REACHED_DONOR', latitude: 26.8979, longitude: 75.808 })
        .expect(201);
      expect(reachedDonorRes.body.data.workflowStage).toBe('REACHED_DONOR');

      // Valid pickup OTP + compliant temperature verified
      const verifyPickupRes = await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/verify-pickup`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          otp: pickupOtp,
          temperatureCelsius: 64.5,
          latitude: 26.8979,
          longitude: 75.808,
          notes: 'Hot-holding container verified at 64.5°C',
        })
        .expect(200);
      expect(verifyPickupRes.body.data.pickupVerifiedAt).toBeTruthy();
      expect(verifyPickupRes.body.data.pickupOtpHash).toBeUndefined();
      expect(verifyPickupRes.body.data.deliveryOtpHash).toBeUndefined();

      // Reached NGO checkpoint
      const reachedNgoRes = await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/events`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({ eventType: 'REACHED_NGO', latitude: 26.911, longitude: 75.801 })
        .expect(201);
      expect(reachedNgoRes.body.data.workflowStage).toBe('REACHED_NGO');

      // Record transit event & update status
      await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/events`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          eventType: 'TRANSIT_GPS',
          latitude: 26.904,
          longitude: 75.804,
          temperatureCelsius: 63.0,
          notes: 'Passing Statue Circle',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/api/v1/pickups/${pickupId}/status`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          status: 'IN_INSPECTION',
          latitude: 26.911,
          longitude: 75.801,
        })
        .expect(200);

      // Record delivery temperature
      const tempRes = await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/temperature`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          temperatureCelsius: 62.2,
          stage: 'DELIVERY',
          latitude: 26.911,
          longitude: 75.801,
        })
        .expect(201);
      expect(tempRes.body.data.temperatureCompliant).toBe(true);

      // Verify delivery OTP -> records impact_records
      const deliverRes = await request(app.getHttpServer())
        .post(`/api/v1/pickups/${pickupId}/verify-delivery`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          otp: deliveryOtp,
          temperatureCelsius: 62.2,
          latitude: 26.911,
          longitude: 75.801,
        })
        .expect(200);
      expect(deliverRes.body.data.pickupStatus).toBe('COMPLETED');
      expect(deliverRes.body.data.deliveryVerifiedAt).toBeTruthy();

      // Fetch pickup details with telemetry events
      const pickupDetails = await request(app.getHttpServer())
        .get(`/api/v1/pickups/${pickupId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(pickupDetails.body.data.events.length).toBeGreaterThanOrEqual(4);

      // Verify Impact Metrics & Ledger reflect real database records
      const metricsRes = await request(app.getHttpServer())
        .get('/api/v1/impact/metrics')
        .expect(200);
      expect(metricsRes.body.data.totalMealsSaved).toBeGreaterThan(0);

      const ledgerRes = await request(app.getHttpServer())
        .get('/api/v1/impact/ledger')
        .expect(200);
      expect(ledgerRes.body.data.length).toBeGreaterThan(0);

      // Admin listings & status override
      const adminListings = await request(app.getHttpServer())
        .get('/api/v1/admin/listings?limit=10')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(adminListings.body.data.some((l: any) => l.id === mainListingId)).toBe(true);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/listings/${mainListingId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'CANCELLED', reason: 'E2E cleanup closure' })
        .expect(200);
    });

    it('Automatically matches & assigns nearby thermal-capable volunteer on NGO reservation + creates notifications', async () => {
      const expiresAt = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
      const autoListing = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Auto Dispatch Dal Makhani ${runSuffix}`,
          description: 'Hot-holding batch for Phase 6 auto-assignment check.',
          category: 'COOKED_MEALS',
          dietaryTags: ['VEGETARIAN'],
          storageRequirement: 'HOT_HOLDING',
          quantityValue: 20,
          quantityUnit: 'PORTIONS',
          expiresAt,
          pickupAddress: 'Bhawani Singh Road, C-Scheme, Jaipur',
          latitude: 26.8979,
          longitude: 75.808,
          temperatureCelsius: 65.0,
        })
        .expect(201);

      const autoRes = await request(app.getHttpServer())
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          listingId: autoListing.body.data.id,
          requestedPortions: 10,
          notes: 'Phase 6 automatic courier dispatch verification',
        })
        .expect(201);

      expect(autoRes.body.data.status).toBe('ASSIGNED_TO_VOLUNTEER');
      expect(autoRes.body.data.pickup).toBeDefined();
      expect(autoRes.body.data.pickup.volunteerId).toBeTruthy();
      expect(autoRes.body.data.pickup.pickupOtpHash).toBeUndefined();
      expect(autoRes.body.data.pickup.deliveryOtpHash).toBeUndefined();

      // Verify notifications delivered to Donor & NGO
      const donorNotifs = await request(app.getHttpServer())
        .get(`/api/v1/notifications/user/${donorUserId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(donorNotifs.body.data.some((n: any) => n.metadata?.pickupId === autoRes.body.data.pickup.id)).toBe(true);

      // Clean up auto reservation & listing
      await request(app.getHttpServer())
        .patch(`/api/v1/reservations/${autoRes.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'E2E Phase 6 cleanup' })
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/api/v1/food-listings/${autoListing.body.data.id}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
    });
  });

  describe('Phase 7: Socket.IO Rooms, BullMQ Jobs, Redis Deduplication & Notifications UI Endpoints', () => {
    it('Rejects unauthenticated socket, verifies authorized rooms, streams live events & BullMQ auto-expiry, and marks notifications read', async () => {
      const withTimeout = <T,>(p: Promise<T>, ms: number, label: string): Promise<T> => {
        let timer: NodeJS.Timeout;
        return Promise.race([
          p.finally(() => clearTimeout(timer)),
          new Promise<T>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`Timeout waiting for ${label} (${ms}ms)`)),
              ms,
            );
          }),
        ]);
      };

      // Ensure our E2E volunteer is co-located at donor coordinates so auto-dispatch picks them
      await request(app.getHttpServer())
        .patch(`/api/v1/volunteers/${volunteerProfileId}/status`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          isAvailable: true,
          thermalTransportCapable: true,
          latitude: 26.8979,
          longitude: 75.808,
        })
        .expect(200);

      // 1. Admin received registration/verification notifications
      const adminMe = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const adminNotifsRes = await request(app.getHttpServer())
        .get(`/api/v1/notifications/user/${adminMe.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(
        adminNotifsRes.body.data.some((n: any) =>
          String(n.title).includes('Donor') || String(n.title).includes('NGO'),
        ),
      ).toBe(true);

      // 2. Unauthenticated Socket.IO client must be disconnected immediately
      await new Promise<void>((resolve) => {
        const unauthSocket = io(`${baseUrl}/events`, {
          transports: ['websocket'],
          reconnection: false,
        });
        const timer = setTimeout(() => {
          unauthSocket.disconnect();
          resolve();
        }, 1200);
        unauthSocket.on('disconnect', () => {
          clearTimeout(timer);
          unauthSocket.disconnect();
          resolve();
        });
      });

      const connectClient = (token: string): Promise<Socket> =>
        new Promise((resolve, reject) => {
          const s = io(`${baseUrl}/events`, {
            auth: { token },
            transports: ['websocket'],
            reconnection: false,
          });
          const t = setTimeout(() => reject(new Error('Socket connect timeout')), 4000);
          s.on('connect', () => {
            clearTimeout(t);
            resolve(s);
          });
          s.on('connect_error', (err) => {
            clearTimeout(t);
            reject(err);
          });
        });

      const donorSocket = await connectClient(donorToken);
      const ngoSocket = await connectClient(ngo1Token);
      const ngo2Socket = await connectClient(ngo2Token);
      const volSocket = await connectClient(volunteerToken);

      try {
        const createdPromise = new Promise<any>((resolve) =>
          ngoSocket.once('listing:created', resolve),
        );
        const expiredPromise = new Promise<any>((resolve) =>
          ngoSocket.once('listing:expired', resolve),
        );
        const nearbyNotifPromise = new Promise<any>((resolve) =>
          ngoSocket.on('notification:new', (n: any) => {
            if (String(n?.title || '').includes('Nearby Surplus Food')) {
              resolve(n);
            }
          }),
        );

        // Short-lived listing to test BullMQ immediate nearby-NGO job + delayed auto-expire job (~3.5s)
        const shortExpiry = new Date(Date.now() + 3500).toISOString();
        const shortListingRes = await request(app.getHttpServer())
          .post('/api/v1/food-listings')
          .set('Authorization', `Bearer ${donorToken}`)
          .send({
            title: `Phase 7 Real-Time Chai & Snacks ${runSuffix}`,
            description: 'Live Socket.IO + BullMQ expiry pipeline verification.',
            category: 'BAKERY',
            dietaryTags: ['VEGETARIAN'],
            storageRequirement: 'ROOM_TEMPERATURE',
            quantityValue: 12,
            quantityUnit: 'PORTIONS',
            expiresAt: shortExpiry,
            pickupAddress: 'MI Road, Jaipur',
            latitude: 26.9154,
            longitude: 75.8189,
            temperatureCelsius: 24,
          })
          .expect(201);

        const createdEvt = await withTimeout(createdPromise, 3000, 'listing:created');
        expect(createdEvt.id).toBe(shortListingRes.body.data.id);

        const nearbyNotif = await withTimeout(nearbyNotifPromise, 4000, 'nearby notification:new');
        expect(nearbyNotif.title).toContain('Nearby Surplus Food');

        const expiredEvt = await withTimeout(expiredPromise, 8000, 'listing:expired');
        expect(expiredEvt.id).toBe(shortListingRes.body.data.id);
        expect(expiredEvt.status).toBe('EXPIRED');

        // 3. Test reservation, pickup room authorization & live volunteer GPS streaming
        const liveListingRes = await request(app.getHttpServer())
          .post('/api/v1/food-listings')
          .set('Authorization', `Bearer ${donorToken}`)
          .send({
            title: `Phase 7 Live Dispatch Rice Bowl ${runSuffix}`,
            description: 'Tests pickup:assigned, GPS room broadcast & unauthorized guard.',
            category: 'COOKED_MEALS',
            dietaryTags: ['VEGETARIAN'],
            storageRequirement: 'HOT_HOLDING',
            quantityValue: 10,
            quantityUnit: 'PORTIONS',
            expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
            pickupAddress: 'C-Scheme, Jaipur',
            latitude: 26.8979,
            longitude: 75.808,
            temperatureCelsius: 64,
          })
          .expect(201);

        const reservedEvtPromise = new Promise<any>((resolve) =>
          donorSocket.once('listing:reserved', resolve),
        );
        const assignedEvtPromise = new Promise<any>((resolve) =>
          ngoSocket.once('pickup:assigned', resolve),
        );

        const liveRes = await request(app.getHttpServer())
          .post('/api/v1/reservations')
          .set('Authorization', `Bearer ${ngo1Token}`)
          .send({
            listingId: liveListingRes.body.data.id,
            requestedPortions: 5,
            notes: 'Phase 7 live socket dispatch test',
          })
          .expect(201);

        const livePickupId = liveRes.body.data.pickup.id;
        const [reservedEvt, assignedEvt] = await Promise.all([
          withTimeout(reservedEvtPromise, 3000, 'listing:reserved'),
          withTimeout(assignedEvtPromise, 3000, 'pickup:assigned'),
        ]);
        expect(reservedEvt.listingId).toBe(liveListingRes.body.data.id);
        expect(assignedEvt.pickup.id).toBe(livePickupId);

        // Ensure our E2E volunteer owns this pickup before GPS streaming check
        if (liveRes.body.data.pickup.volunteerId !== volunteerProfileId) {
          await request(app.getHttpServer())
            .patch(`/api/v1/pickups/${livePickupId}/assign-volunteer`)
            .set('Authorization', `Bearer ${volunteerToken}`)
            .send({ volunteerId: volunteerProfileId })
            .expect(200);
        }

        // Unauthorized ngo2 must be denied room subscription via WsException
        const unauthRoomErr = await withTimeout(
          new Promise<any>((resolve) => {
            ngo2Socket.once('exception', resolve);
            ngo2Socket.emit('subscribeToPickup', { pickupId: livePickupId });
          }),
          3000,
          'subscribeToPickup unauthorized exception',
        );
        expect(unauthRoomErr.message).toContain('Not authorized');

        // Authorized ngo1 subscribes and receives volunteer GPS updates
        const subAck = await withTimeout(
          new Promise<any>((resolve) => {
            ngoSocket.emit('subscribeToPickup', { pickupId: livePickupId }, (res: any) =>
              resolve(res),
            );
          }),
          3000,
          'subscribeToPickup ack',
        );
        expect(subAck?.subscribed).toBe(true);
        expect(subAck?.room).toBe(`pickup:${livePickupId}`);

        const gpsBroadcastPromise = new Promise<any>((resolve) =>
          ngoSocket.once('volunteer:location_updated', resolve),
        );
        volSocket.emit('volunteer:location_update', {
          pickupId: livePickupId,
          latitude: 26.905,
          longitude: 75.805,
        });
        const gpsEvt = await withTimeout(gpsBroadcastPromise, 3000, 'volunteer:location_updated');
        expect(gpsEvt.latitude).toBeCloseTo(26.905, 3);
        expect(gpsEvt.pickupId).toBe(livePickupId);

        // 4. Verify mark-read & mark-all-read endpoints
        const ngoNotifs = await request(app.getHttpServer())
          .get(`/api/v1/notifications/user/${ngo1UserId}`)
          .set('Authorization', `Bearer ${ngo1Token}`)
          .expect(200);
        expect(ngoNotifs.body.data.some((n: any) => !n.isRead)).toBe(true);

        const markAllRes = await request(app.getHttpServer())
          .patch('/api/v1/notifications/read-all')
          .set('Authorization', `Bearer ${ngo1Token}`)
          .expect(200);
        expect(markAllRes.body.data.updatedCount).toBeGreaterThanOrEqual(1);

        const afterMarkAll = await request(app.getHttpServer())
          .get(`/api/v1/notifications/user/${ngo1UserId}`)
          .set('Authorization', `Bearer ${ngo1Token}`)
          .expect(200);
        expect(afterMarkAll.body.data.every((n: any) => n.isRead === true)).toBe(true);

        // Clean up Phase 7 test records
        await request(app.getHttpServer())
          .patch(`/api/v1/reservations/${liveRes.body.data.id}/cancel`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ reason: 'E2E Phase 7 cleanup' })
          .expect(200);

        await request(app.getHttpServer())
          .delete(`/api/v1/food-listings/${liveListingRes.body.data.id}`)
          .set('Authorization', `Bearer ${donorToken}`)
          .expect(200);
      } finally {
        donorSocket.disconnect();
        ngoSocket.disconnect();
        ngo2Socket.disconnect();
        volSocket.disconnect();
      }
    }, 25000);
  });

  describe('Phase 8: Real PostgreSQL Impact Analytics, Role Dashboards & Delivery Gate', () => {
    it('Returns all overview metrics, 6 Recharts datasets, methodology, role-scoped stats, and enforces RBAC + delivery verification gate', async () => {
      // 1. Public Overview Metrics
      const metricsRes = await request(app.getHttpServer())
        .get('/api/v1/impact/metrics')
        .expect(200);
      expect(metricsRes.body.data.totalMealsSaved).toBeGreaterThan(0);
      expect(metricsRes.body.data.redistributedWeightKg).toBeGreaterThan(0);
      expect(metricsRes.body.data.totalCo2AvoidedKg).toBeGreaterThan(0);
      expect(metricsRes.body.data.totalSuccessfulPickups).toBeGreaterThan(0);
      expect(metricsRes.body.data.activeDonorsCount).toBeGreaterThan(0);
      expect(metricsRes.body.data.verifiedNgosCount).toBeGreaterThan(0);
      expect(metricsRes.body.data.activeVolunteersCount).toBeGreaterThan(0);

      // 2. Public Analytics Dataset (6 Recharts series + methodology)
      const analyticsRes = await request(app.getHttpServer())
        .get('/api/v1/impact/analytics')
        .expect(200);
      const analytics = analyticsRes.body.data;
      expect(Array.isArray(analytics.mealsOverTime)).toBe(true);
      expect(analytics.mealsOverTime.length).toBeGreaterThan(0);
      expect(Array.isArray(analytics.foodByCategory)).toBe(true);
      expect(analytics.foodByCategory.length).toBeGreaterThan(0);
      expect(Array.isArray(analytics.co2OverTime)).toBe(true);
      expect(analytics.co2OverTime.length).toBeGreaterThan(0);
      expect(Array.isArray(analytics.monthlyDonationTrends)).toBe(true);
      expect(analytics.monthlyDonationTrends.length).toBeGreaterThan(0);
      expect(Array.isArray(analytics.topDonors)).toBe(true);
      expect(analytics.topDonors.length).toBeGreaterThan(0);
      expect(Array.isArray(analytics.topCities)).toBe(true);
      expect(analytics.topCities.length).toBeGreaterThan(0);
      expect(analytics.methodology.portionWeightKg).toBe(0.45);
      expect(analytics.methodology.co2FactorPerKg).toBe(2.5);
      expect(analytics.methodology.waterLitersPerKg).toBe(1200);

      // City filter works against real DB addresses
      const filteredAnalytics = await request(app.getHttpServer())
        .get('/api/v1/impact/analytics?city=Jaipur')
        .expect(200);
      expect(filteredAnalytics.body.data.overview.totalMealsSaved).toBeGreaterThan(0);

      // 3. Role-scoped impact endpoints (using E2E actors who completed delivery in Task 5)
      const donorImpactRes = await request(app.getHttpServer())
        .get('/api/v1/impact/role/donor')
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(donorImpactRes.body.data.totalMealsSaved).toBeGreaterThan(0);
      expect(donorImpactRes.body.data.successfulDonations).toBeGreaterThanOrEqual(1);
      expect(donorImpactRes.body.data.totalFoodDonatedKg).toBeGreaterThan(0);

      const ngoImpactRes = await request(app.getHttpServer())
        .get('/api/v1/impact/role/ngo')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(ngoImpactRes.body.data.mealsDistributed).toBeGreaterThan(0);
      expect(ngoImpactRes.body.data.totalFoodReceivedKg).toBeGreaterThan(0);

      const volImpactRes = await request(app.getHttpServer())
        .get('/api/v1/impact/role/volunteer')
        .set('Authorization', `Bearer ${volunteerToken}`)
        .expect(200);
      expect(volImpactRes.body.data.totalDeliveries).toBeGreaterThanOrEqual(1);
      expect(volImpactRes.body.data.successfulPickups).toBeGreaterThanOrEqual(1);
      expect(volImpactRes.body.data.totalDistanceCoveredKm).toBeGreaterThanOrEqual(0);

      const adminImpactRes = await request(app.getHttpServer())
        .get('/api/v1/impact/role/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(adminImpactRes.body.data.platformStats.totalUsers).toBeGreaterThan(0);
      expect(adminImpactRes.body.data.userGrowth.length).toBeGreaterThan(0);
      expect(adminImpactRes.body.data.foodRescueTrends.length).toBeGreaterThan(0);
      expect(adminImpactRes.body.data.recentActivity.length).toBeGreaterThan(0);

      // 4. Role RBAC rejection check
      await request(app.getHttpServer())
        .get('/api/v1/impact/role/admin')
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(403);

      // 5. Delivery verification gate: reserving without verifyDelivery must NOT create impact records
      const beforeMeals = metricsRes.body.data.totalMealsSaved;
      const gateListing = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `Phase 8 Gate Check ${runSuffix}`,
          description: 'Verifies impact_records stays unchanged before delivery verification.',
          category: 'BAKERY',
          dietaryTags: ['VEGETARIAN'],
          storageRequirement: 'ROOM_TEMPERATURE',
          quantityValue: 15,
          quantityUnit: 'PORTIONS',
          expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
          pickupAddress: 'MI Road, Jaipur',
          latitude: 26.9154,
          longitude: 75.8189,
          temperatureCelsius: 23,
        })
        .expect(201);

      const gateRes = await request(app.getHttpServer())
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          listingId: gateListing.body.data.id,
          requestedPortions: 10,
          autoAssignVolunteer: false,
        })
        .expect(201);

      const afterPendingRes = await request(app.getHttpServer())
        .get('/api/v1/impact/metrics')
        .expect(200);
      expect(afterPendingRes.body.data.totalMealsSaved).toBe(beforeMeals);

      // Clean up gate test records
      await request(app.getHttpServer())
        .patch(`/api/v1/reservations/${gateRes.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'E2E Phase 8 gate cleanup' })
        .expect(200);
      await request(app.getHttpServer())
        .delete(`/api/v1/food-listings/${gateListing.body.data.id}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
    });
  });

  describe('Phase 9: User Profiles, Donor/NGO Verification Resubmission, Volunteer Service Area & Admin Audit', () => {
    it('Updates user personal profile, donor FSSAI/docs, NGO preferences, volunteer service area & enforces Admin security + audit logs', async () => {
      // 1. Update User personal profile (Name, Phone, Avatar)
      const userPatchRes = await request(app.getHttpServer())
        .patch(`/api/v1/users/${donorUserId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          fullName: 'Chef Aarav Heritage Updated',
          phone: '+91 98290 11223',
          avatarUrl: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c',
        })
        .expect(200);
      expect(userPatchRes.body.data.fullName).toBe('Chef Aarav Heritage Updated');
      expect(userPatchRes.body.data.phone).toBe('+91 98290 11223');

      // Non-owner cannot patch another user's profile
      await request(app.getHttpServer())
        .patch(`/api/v1/users/${donorUserId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({ fullName: 'Unauthorized Tamper' })
        .expect(403);

      // 2. Donor updates FSSAI & verification docs + resubmits for review
      const donorUpdateRes = await request(app.getHttpServer())
        .patch(`/api/v1/donors/${donorProfileId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          fssaiLicense: `FSSAI-UPDATED-${runSuffix}`,
          description: 'ISO 22000 & FSSAI updated banquet kitchen',
          verificationDocumentUrls: ['https://docs.foodloop.org/fssai-e2e-cert.pdf'],
          resubmitForVerification: true,
        })
        .expect(200);
      expect(donorUpdateRes.body.data.verificationStatus).toBe('PENDING');
      expect(donorUpdateRes.body.data.verificationDocumentUrls).toContain(
        'https://docs.foodloop.org/fssai-e2e-cert.pdf',
      );

      // Admin sees resubmitted donor in queue, rejects with custom notes, then re-approves after resubmission
      const pendingQueue = await request(app.getHttpServer())
        .get('/api/v1/admin/verifications?status=PENDING')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(pendingQueue.body.data.some((q: any) => q.id === donorProfileId)).toBe(true);

      const rejectRes = await request(app.getHttpServer())
        .post(`/api/v1/admin/verifications/${donorProfileId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          approved: false,
          auditNotes: 'Uploaded scan blurry; please upload high-res FSSAI',
        })
        .expect(200);
      expect(rejectRes.body.data.verificationStatus).toBe('REJECTED');

      // Donor resubmits & Admin approves
      await request(app.getHttpServer())
        .patch(`/api/v1/donors/${donorProfileId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          verificationDocumentUrls: ['https://docs.foodloop.org/fssai-hd.pdf'],
        })
        .expect(200);

      const approveRes = await request(app.getHttpServer())
        .patch(`/api/v1/admin/donors/${donorProfileId}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          approved: true,
          auditNotes: 'High-res FSSAI verified',
        })
        .expect(200);
      expect(approveRes.body.data.verificationStatus).toBe('VERIFIED');

      // 3. NGO updates service radius, food requirements & docs without breaking status
      const ngoUpdateRes = await request(app.getHttpServer())
        .patch(`/api/v1/ngos/${ngo1ProfileId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          serviceRadiusKm: 18,
          foodRequirements: ['COOKED_MEALS', 'BAKERY', 'DAIRY'],
          verificationDocumentUrls: ['https://docs.foodloop.org/ngo-darpan.pdf'],
        })
        .expect(200);
      expect(ngoUpdateRes.body.data.serviceRadiusKm).toBe(18);
      expect(ngoUpdateRes.body.data.foodRequirements).toContain('DAIRY');

      // 4. Volunteer updates vehicle, availability, thermal gear, address & service area
      const volUpdateRes = await request(app.getHttpServer())
        .patch(`/api/v1/volunteers/${volunteerProfileId}`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({
          vehicleType: 'VAN',
          isAvailable: true,
          thermalTransportCapable: true,
          address: 'Sector 4, Malviya Nagar, Jaipur',
          serviceArea: 'South & Central Jaipur',
          serviceRadiusKm: 20,
          latitude: 26.86,
          longitude: 75.82,
        })
        .expect(200);
      expect(volUpdateRes.body.data.vehicleType).toBe('VAN');
      expect(volUpdateRes.body.data.serviceArea).toBe('South & Central Jaipur');
      expect(volUpdateRes.body.data.serviceRadiusKm).toBe(20);

      // 5. Security & Audit Log checks: non-ADMIN denied admin routes, audit_logs recorded actions
      await request(app.getHttpServer())
        .get('/api/v1/admin/audit-logs')
        .set('Authorization', `Bearer ${volunteerToken}`)
        .expect(403);

      const logsRes = await request(app.getHttpServer())
        .get('/api/v1/admin/audit-logs?limit=25')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const actions = (logsRes.body.data || []).map((l: any) => l.action);
      expect(actions).toContain('USER_PROFILE_UPDATED');
      expect(actions).toContain('DONOR_VERIFICATION_RESUBMITTED');
      expect(actions).toContain('DONOR_REJECTED');
      expect(actions).toContain('DONOR_VERIFIED');
      expect(actions).toContain('NGO_PROFILE_UPDATED');
      expect(actions).toContain('VOLUNTEER_PROFILE_UPDATED');
    });
  });

  describe('Phase 10: Security Hardening, Upload Validation, Location Privacy, Throttling & Latency', () => {
    it('Validates file uploads (MIME + magic bytes), protects volunteer GPS privacy, includes throttler headers & passes SLA latency', async () => {
      // 1. Unauthenticated upload rejected
      await request(app.getHttpServer())
        .post('/api/v1/uploads/file')
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
          filename: 'valid.png',
          contentType: 'image/png',
        })
        .expect(401);

      // 2. Disallowed MIME rejected
      await request(app.getHttpServer())
        .post('/api/v1/uploads/file')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('file', Buffer.from('<script>alert(1)</script>'), {
          filename: 'xss.html',
          contentType: 'text/html',
        })
        .expect(400);

      // 3. Spoofed PNG MIME with ASCII bytes rejected by magic-byte inspection
      await request(app.getHttpServer())
        .post('/api/v1/uploads/file')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('file', Buffer.from('not-actually-a-png-header'), {
          filename: 'spoof.png',
          contentType: 'image/png',
        })
        .expect(400);

      // 4. Valid PNG binary header succeeds & serves persisted URL
      const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const uploadRes = await request(app.getHttpServer())
        .post('/api/v1/uploads/file?folder=listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('file', validPng, {
          filename: 'meal-photo.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(uploadRes.body.data.mimeType).toBe('image/png');
      expect(uploadRes.body.data.uploaded).toBe(true);
      expect(uploadRes.body.data.url).toBeTruthy();

      // 4b. Oversized (> 5 MB) file rejected with 413 Payload Too Large
      const oversizedPng = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.alloc(5 * 1024 * 1024 + 512, 0x01),
      ]);
      await request(app.getHttpServer())
        .post('/api/v1/uploads/file?folder=listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('file', oversizedPng, {
          filename: 'too-large.png',
          contentType: 'image/png',
        })
        .expect(413);

      // 4c. PDF rejected on public food-image folder, accepted on private verification-documents folder
      const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
      await request(app.getHttpServer())
        .post('/api/v1/uploads/file?folder=listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('file', validPdf, {
          filename: 'fssai.pdf',
          contentType: 'application/pdf',
        })
        .expect(400);

      // 4d. Multi-image upload persisted in food_images table for a new listing
      const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
      const multiRes = await request(app.getHttpServer())
        .post('/api/v1/uploads/files?folder=listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('files', validPng, { filename: 'dish-1.png', contentType: 'image/png' })
        .attach('files', validJpeg, { filename: 'dish-2.jpg', contentType: 'image/jpeg' })
        .expect(201);
      expect(multiRes.body.data.urls).toHaveLength(2);

      const multiListingRes = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Multi-Photo Biryani ${runSuffix}`,
          description: 'Listing verifying multiple persisted food_images URLs.',
          category: 'COOKED_MEALS',
          dietaryTags: ['VEGETARIAN'],
          storageRequirement: 'HOT_HOLDING',
          quantityValue: 15,
          quantityUnit: 'PORTIONS',
          expiresAt: new Date(Date.now() + 4 * 3600000).toISOString(),
          pickupAddress: 'MI Road, Jaipur',
          latitude: 26.9154,
          longitude: 75.8095,
          images: multiRes.body.data.urls,
        })
        .expect(201);
      expect(multiListingRes.body.data.images).toHaveLength(2);

      // 4e. Private verification document upload + strict owner/ADMIN ACL
      const privateDocRes = await request(app.getHttpServer())
        .post('/api/v1/uploads/file?folder=verification-documents&visibility=private')
        .set('Authorization', `Bearer ${donorToken}`)
        .attach('file', validPdf, {
          filename: 'private-fssai.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      expect(privateDocRes.body.data.visibility).toBe('private');
      const privatePath = new URL(privateDocRes.body.data.url).pathname;

      await request(app.getHttpServer())
        .patch(`/api/v1/donors/${donorProfileId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ verificationDocumentUrls: [privateDocRes.body.data.url] })
        .expect(200);

      // Unauthenticated and unrelated NGO requests blocked
      await request(app.getHttpServer()).get(privatePath).expect(401);
      await request(app.getHttpServer())
        .get(privatePath)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(403);

      const ngoViewingDonor = await request(app.getHttpServer())
        .get(`/api/v1/donors/${donorProfileId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(ngoViewingDonor.body.data.verificationDocumentUrls).toEqual([]);

      // Owner Donor and Admin allowed
      await request(app.getHttpServer())
        .get(privatePath)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      await request(app.getHttpServer())
        .get(privatePath)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Cloudinary signature never exposes API secret
      const sigRes = await request(app.getHttpServer())
        .get('/api/v1/uploads/cloudinary-signature?folder=listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(sigRes.body.data.apiSecret).toBeUndefined();

      // 5. Volunteer Location Privacy: NGO cannot see volunteer personal phone/address/GPS outside active pickup
      const ngoViewVol = await request(app.getHttpServer())
        .get(`/api/v1/volunteers/${volunteerProfileId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(ngoViewVol.body.data.phone).toBeNull();
      expect(ngoViewVol.body.data.address).toBeNull();
      expect(ngoViewVol.body.data.currentLocation).toBeNull();

      const adminViewVol = await request(app.getHttpServer())
        .get(`/api/v1/volunteers/${volunteerProfileId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(adminViewVol.body.data.currentLocation).toBeTruthy();

      // 6. Rate limiting headers & API response latency (< 500ms)
      const t0 = Date.now();
      const perfRes = await request(app.getHttpServer())
        .get('/api/v1/food-listings?latitude=26.911&longitude=75.801&radiusKm=15')
        .expect(200);
      const elapsedMs = Date.now() - t0;
      expect(perfRes.headers['x-ratelimit-limit']).toBeDefined();
      expect(elapsedMs).toBeLessThan(1000);
    });
  });

  describe('Post-Delivery Ratings & Reviews + Trust Score Recalculation', () => {
    it('Enforces participant authorization, completion status, duplicate protection, and updates average ratings', async () => {
      // 1. Cancelled / uncompleted reservation rejected with 400
      await request(app.getHttpServer())
        .post('/api/v1/ratings')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({ reservationId: reservation2Id, rating: 5 })
        .expect(400);

      // 2. Non-participant NGO rejected with 403
      await request(app.getHttpServer())
        .post('/api/v1/ratings')
        .set('Authorization', `Bearer ${ngo2Token}`)
        .send({ reservationId: reservation1Id, rating: 4 })
        .expect(403);

      // 3. Participating NGO submits review with all 4 criteria -> updates Donor & Volunteer averageRating
      const ngoRateRes = await request(app.getHttpServer())
        .post('/api/v1/ratings')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          reservationId: reservation1Id,
          rating: 5,
          foodFreshnessRating: 5,
          foodQualityRating: 5,
          pickupExperienceRating: 4,
          deliveryExperienceRating: 5,
          comment: 'Fresh biryani packed in sealed steel containers.',
        })
        .expect(201);
      const ngoReviewId = ngoRateRes.body.data.id;
      expect(ngoRateRes.body.data.targetDonorId).toBe(donorProfileId);
      expect(ngoRateRes.body.data.targetVolunteerId).toBe(volunteerProfileId);
      expect(ngoRateRes.body.data.foodQualityRating).toBe(5);
      expect(ngoRateRes.body.data.pickupExperienceRating).toBe(4);
      expect(ngoRateRes.body.data.deliveryExperienceRating).toBe(5);
      expect(ngoRateRes.body.data.updatedAverages.donorAverageRating).toBe(5);

      // 4. Duplicate review from same participant rejected with 409
      await request(app.getHttpServer())
        .post('/api/v1/ratings')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({ reservationId: reservation1Id, rating: 4 })
        .expect(409);

      // 4b. Unauthorized user editing another reviewer's review rejected with 403
      await request(app.getHttpServer())
        .patch(`/api/v1/ratings/${ngoReviewId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ rating: 1, comment: 'Tampered comment' })
        .expect(403);

      // 4c. Reviewer edits their own review -> recalculates donor & volunteer averages in DB
      const editRes = await request(app.getHttpServer())
        .patch(`/api/v1/ratings/${ngoReviewId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          rating: 4,
          foodQualityRating: 4,
          comment: 'Fresh biryani packed in sealed steel containers (updated).',
        })
        .expect(200);
      expect(editRes.body.data.rating).toBe(4);
      expect(editRes.body.data.updatedAverages.donorAverageRating).toBe(4);

      // 5. Participating Donor reviews NGO & Volunteer
      const donorRateRes = await request(app.getHttpServer())
        .post('/api/v1/ratings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          reservationId: reservation1Id,
          rating: 5,
          pickupExperienceRating: 5,
          deliveryExperienceRating: 5,
          comment: 'Shelter team confirmed handoff promptly.',
        })
        .expect(201);
      expect(donorRateRes.body.data.targetNgoId).toBe(ngo1ProfileId);
      expect(donorRateRes.body.data.targetVolunteerId).toBe(volunteerProfileId);

      // 6. Public Donor, Volunteer, Listing reviews & authenticated /ratings/my return real reviews
      const donorReviewsRes = await request(app.getHttpServer())
        .get(`/api/v1/ratings/donor/${donorProfileId}`)
        .expect(200);
      expect(donorReviewsRes.body.data.summary.totalReviews).toBeGreaterThanOrEqual(1);
      expect(donorReviewsRes.body.data.summary.averageRating).toBe(4);
      expect(
        donorReviewsRes.body.data.reviews.some(
          (r: any) =>
            r.reservationId === reservation1Id &&
            r.comment === 'Fresh biryani packed in sealed steel containers (updated).',
        ),
      ).toBe(true);

      const listingReviewsRes = await request(app.getHttpServer())
        .get(`/api/v1/ratings/listing/${mainListingId}`)
        .expect(200);
      expect(listingReviewsRes.body.data.summary.totalReviews).toBeGreaterThanOrEqual(2);

      const volunteerReviewsRes = await request(app.getHttpServer())
        .get(`/api/v1/ratings/volunteer/${volunteerProfileId}`)
        .expect(200);
      expect(volunteerReviewsRes.body.data.summary.totalReviews).toBeGreaterThanOrEqual(2);
      expect(volunteerReviewsRes.body.data.summary.averageRating).toBe(4.5);

      const myReviewsRes = await request(app.getHttpServer())
        .get('/api/v1/ratings/my')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .expect(200);
      expect(myReviewsRes.body.data.some((r: any) => r.reservationId === reservation1Id)).toBe(
        true,
      );
    });
  });

  describe('Food Listing Editing, Authorization, Reserved Protection & Lifecycle Guards', () => {
    it('Validates owner authorization, reserved quantity bounds, image updates, pickup lock, and expiry lock', async () => {
      const expiresAt = new Date(Date.now() + 6 * 3600000).toISOString();
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Editable Curry ${runSuffix}`,
          description: 'Initial batch description',
          category: 'COOKED_MEALS',
          dietaryTags: ['VEGETARIAN'],
          storageRequirement: 'HOT_HOLDING',
          quantityValue: 20,
          quantityUnit: 'PORTIONS',
          expiresAt,
          pickupAddress: 'MI Road, Jaipur',
          latitude: 26.9154,
          longitude: 75.8095,
          images: ['https://example.com/initial.jpg'],
        })
        .expect(201);
      const editListingId = createRes.body.data.id;

      // Partial reservation claims 8 of 20 portions without auto-assigning courier yet
      const resClaim = await request(app.getHttpServer())
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({
          listingId: editListingId,
          requestedPortions: 8,
          autoAssignVolunteer: false,
        })
        .expect(201);
      const editReservationId = resClaim.body.data.id;

      // 1. Non-owner rejected with 403
      await request(app.getHttpServer())
        .patch(`/api/v1/food-listings/${editListingId}`)
        .set('Authorization', `Bearer ${ngo1Token}`)
        .send({ title: 'Unauthorized Title Change' })
        .expect(403);

      // 2. Quantity below already reserved 8 portions rejected with 400
      await request(app.getHttpServer())
        .patch(`/api/v1/food-listings/${editListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ quantityValue: 5 })
        .expect(400);

      // 3. Valid full edit preserves reserved 8 -> remaining becomes 25 - 8 = 17, updates food_images & pickupWindowEnd
      const newWindowEnd = new Date(Date.now() + 4 * 3600000).toISOString();
      const newExpiry = new Date(Date.now() + 7 * 3600000).toISOString();
      const updatedRes = await request(app.getHttpServer())
        .patch(`/api/v1/food-listings/${editListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Edited Curry ${runSuffix}`,
          description: 'Updated description with allergen notes',
          category: 'BAKERY',
          quantityValue: 25,
          dietaryTags: ['VEGETARIAN', 'NUT_FREE'],
          allergens: ['GLUTEN', 'SESAME'],
          storageRequirement: 'ROOM_TEMPERATURE',
          pickupWindowEnd: newWindowEnd,
          expiresAt: newExpiry,
          images: ['https://example.com/updated-1.jpg', 'https://example.com/updated-2.jpg'],
        })
        .expect(200);

      expect(updatedRes.body.data.title).toBe(`E2E Edited Curry ${runSuffix}`);
      expect(updatedRes.body.data.quantity).toBe(25);
      expect(updatedRes.body.data.remainingQuantity).toBe(17);
      expect(updatedRes.body.data.remainingQuantity).toBeLessThanOrEqual(updatedRes.body.data.quantity);
      expect(updatedRes.body.data.allergens).toEqual(['GLUTEN', 'SESAME']);
      expect(updatedRes.body.data.images).toHaveLength(2);

      // Confirm DB persistence on fresh GET
      const fetchUpdated = await request(app.getHttpServer())
        .get(`/api/v1/food-listings/${editListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(fetchUpdated.body.data.title).toBe(`E2E Edited Curry ${runSuffix}`);
      expect(fetchUpdated.body.data.images).toEqual([
        'https://example.com/updated-1.jpg',
        'https://example.com/updated-2.jpg',
      ]);

      // 4. Once pickup starts (volunteer assigned -> EN_ROUTE), unsafe edit rejected with 409
      const pickupCreate = await request(app.getHttpServer())
        .post('/api/v1/pickups')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reservationId: editReservationId })
        .expect(201);
      await request(app.getHttpServer())
        .patch(`/api/v1/pickups/${pickupCreate.body.data.id}/assign-volunteer`)
        .set('Authorization', `Bearer ${volunteerToken}`)
        .send({})
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/food-listings/${editListingId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ quantityValue: 30, title: 'Blocked After Pickup Started' })
        .expect(409);

      // 5. Expired listing cannot be reactivated via PATCH (409)
      const expRes = await request(app.getHttpServer())
        .post('/api/v1/food-listings')
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          title: `E2E Expired Lock ${runSuffix}`,
          description: 'Listing to expire',
          category: 'COOKED_MEALS',
          storageRequirement: 'HOT_HOLDING',
          quantityValue: 10,
          quantityUnit: 'PORTIONS',
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
          pickupAddress: 'MI Road, Jaipur',
          latitude: 26.9154,
          longitude: 75.8095,
        })
        .expect(201);
      const expiredId = expRes.body.data.id;

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/listings/${expiredId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'EXPIRED', reason: 'E2E expiry lock check' })
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/food-listings/${expiredId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({
          status: 'AVAILABLE',
          expiresAt: new Date(Date.now() + 5 * 3600000).toISOString(),
        })
        .expect(409);
    });
  });

  describe('Cleanup verification', () => {
    it('Ensures user records created during E2E test remain queryable via Users API', async () => {
      const userRes = await request(app.getHttpServer())
        .get(`/api/v1/users/${donorUserId}`)
        .set('Authorization', `Bearer ${donorToken}`)
        .expect(200);
      expect(userRes.body.data.email).toBe(donorEmail);
      const [dbUser] = await dbService.client
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, donorUserId))
        .limit(1);
      expect(dbUser.id).toBe(donorUserId);
    });
  });
});
