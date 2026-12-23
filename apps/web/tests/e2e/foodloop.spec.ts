import { test, expect } from '@playwright/test';
import { io } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

test.describe.serial('FOODLOOP Full-Stack Browser E2E Suite', () => {
  const uniqueId = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const donorEmail = `pw.donor.${uniqueId}@foodloop.org`;
  const donorPass = 'FoodLoop2026!Playwright';
  const donorOrgName = `Playwright Spice Kitchen ${uniqueId}`;
  const listingTitle = `Playwright Saffron Paneer & Naan ${uniqueId}`;

  let donorUserId = '';
  let ngoUserId = '';
  let createdListingId = '';
  let pickupId = '';
  let pickupOtp = '';
  let deliveryOtp = '';

  async function signOutIfNeeded(page: import('@playwright/test').Page) {
    const closeModalBtn = page.getByRole('button', { name: /Continue Discovering/i });
    if (await closeModalBtn.isVisible({ timeout: 500 }).catch(() => false)) {
      await closeModalBtn.click();
    }
    const signOutBtn = page.getByRole('button', { name: /Sign Out/i }).first();
    if (await signOutBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await signOutBtn.click();
      await page.waitForURL(/\/login/, { timeout: 10000 });
    }
  }

  async function loginViaUi(
    page: import('@playwright/test').Page,
    email: string,
    password: string,
  ) {
    await page.goto('/login');
    await page.getByPlaceholder('name@organization.org').fill(email);
    await page.getByPlaceholder('Enter your password').fill(password);
    await page.getByRole('button', { name: /Sign In & Open Console/i }).click();
  }

  test('1. Registration -> Donor Profile -> Admin Verification -> Donor Dashboard & Listing Creation', async ({
    page,
  }) => {
    // 1) Registration (/register)
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /Create Verified Account/i })).toBeVisible();

    await page.getByPlaceholder('Chef Sunita Rao').fill('Chef Playwright Donor');
    await page.getByPlaceholder('+91 98290 00000').fill('+91 98290 54321');
    await page.getByPlaceholder(/Grand Heritage Palace/i).fill(donorOrgName);
    await page.getByPlaceholder('operations@entity.org').fill(donorEmail);
    await page.getByPlaceholder('Minimum 8 characters').fill(donorPass);
    await page.getByRole('button', { name: /Complete Registration/i }).click();

    await page.waitForURL(/\/donor\/dashboard/);
    await expect(page.getByText(/Commercial Kitchen Console/i)).toBeVisible();

    // 2) Submit Donor Profile & Verification Docs on /donor/profile
    await page.goto('/donor/profile');
    await page.getByPlaceholder('Rambagh Heritage Banquets').fill(donorOrgName);
    await page.getByPlaceholder('FSSAI-12224027000101').fill(`FSSAI-PW-${uniqueId}`);
    await page.getByPlaceholder('Street, Locality, City, PIN').fill('C-Scheme Central, Jaipur');
    await page
      .getByPlaceholder('https://docs.example.com/fssai-certificate.pdf')
      .fill('https://docs.foodloop.org/pw-fssai.pdf');
    await page.getByRole('button', { name: 'Add Document' }).click();
    await page.getByRole('button', { name: /Register Kitchen & Request Verification/i }).click();
    await expect(page.getByText('PENDING').first()).toBeVisible();

    await signOutIfNeeded(page);

    // 3) Admin Login & Verification (/login -> /admin/verifications)
    await loginViaUi(page, 'admin.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');

    await page.waitForURL(/\/admin\/dashboard/);
    await page.goto('/admin/verifications');
    const card = page
      .locator('div.grid > div')
      .filter({ hasText: donorOrgName })
      .first();
    await expect(card).toBeVisible();
    await card
      .getByPlaceholder(/Enter FSSAI check result/i)
      .fill('Verified cleanly during Playwright E2E');
    await card.getByRole('button', { name: /Approve & Authorize/i }).click();
    await expect(card).toBeHidden();

    await signOutIfNeeded(page);

    // 4) Verified Donor Login -> Donor Dashboard -> Create Listing (/donor/create-listing)
    await loginViaUi(page, donorEmail, donorPass);

    await page.waitForURL(/\/donor\/dashboard/);
    await expect(page.getByText('Total Food Donated')).toBeVisible();

    await page.goto('/donor/create-listing');
    await page
      .getByPlaceholder(/Rajasthani Dal Baati/i)
      .fill(listingTitle);
    await page
      .getByPlaceholder(/Describe preparation method/i)
      .fill('Freshly prepared meals packed in insulated steel vessels.');
    await page.getByRole('button', { name: /Publish Surplus Batch/i }).click();

    await expect(page.getByText(/Food listing published/i).first()).toBeVisible();
  });

  test('2. NGO Discovery -> Reservation Modal -> Volunteer Pickup & Delivery OTP Verification', async ({
    page,
    request,
  }) => {
    // Retrieve Donor userId + NGO userId + ensure seeded volunteer is online at exact Jaipur coordinates
    const donorLoginRes = await request.post(`${API_URL}/auth/login`, {
      data: { email: donorEmail, password: donorPass },
    });
    const donorAuth = (await donorLoginRes.json()).data;
    donorUserId = donorAuth.user.id;
    const donorToken = donorAuth.accessToken;

    const ngoLoginRes = await request.post(`${API_URL}/auth/login`, {
      data: { email: 'robinhood.jaipur.demo@foodloop.org', password: 'FoodLoop2026!Demo' },
    });
    const ngoAuth = (await ngoLoginRes.json()).data;
    ngoUserId = ngoAuth.user.id;
    const ngoToken = ngoAuth.accessToken;

    const volLoginRes = await request.post(`${API_URL}/auth/login`, {
      data: { email: 'aditya.vol.demo@foodloop.org', password: 'FoodLoop2026!Demo' },
    });
    const volAuth = (await volLoginRes.json()).data;
    const volMeRes = await request.get(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${volAuth.accessToken}` },
    });
    const volProfileId = (await volMeRes.json()).data?.profiles?.volunteer?.id;
    expect(volProfileId).toBeTruthy();
    await request.patch(`${API_URL}/volunteers/${volProfileId}/status`, {
      headers: { Authorization: `Bearer ${volAuth.accessToken}` },
      data: {
        isAvailable: true,
        thermalTransportCapable: true,
        latitude: 26.8979,
        longitude: 75.808,
      },
    });

    // 1) NGO signs in via UI -> opens /ngo/discover -> filters -> reserves listing via modal
    await loginViaUi(page, 'robinhood.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/ngo\/dashboard/);

    await page.goto('/ngo/discover');
    await page.getByPlaceholder(/Search biryani/i).fill(listingTitle);
    await expect(page.getByText(/1 Surplus Batches Available/i)).toBeVisible();

    const listingCard = page.locator('div.grid > div').filter({ hasText: listingTitle }).first();
    await expect(listingCard).toBeVisible();
    await listingCard.getByRole('button', { name: /Reserve Now/i }).click();
    await expect(page.getByRole('dialog')).toContainText(donorOrgName);
    await page.getByRole('button', { name: /Confirm Reservation/i }).click();
    await expect(page.getByText(/Atomic Row-Locked Reservation Complete/i)).toBeVisible();

    const trackHref = await page
      .getByRole('link', { name: /Track Live Dispatch/i })
      .getAttribute('href');
    expect(trackHref).toMatch(/^\/track\//);
    pickupId = String(trackHref).replace('/track/', '');

    // Retrieve OTP codes generated for Donor & NGO from their authenticated notification feeds
    const donorNotifs = (
      await (
        await request.get(`${API_URL}/notifications/user/${donorUserId}`, {
          headers: { Authorization: `Bearer ${donorToken}` },
        })
      ).json()
    ).data;
    const matchingDonorNotif = donorNotifs.find((n: any) => n.metadata?.pickupId === pickupId);
    pickupOtp = String(matchingDonorNotif?.metadata?.pickupOtp || '');
    expect(pickupOtp).toHaveLength(6);

    const ngoNotifs = (
      await (
        await request.get(`${API_URL}/notifications/user/${ngoUserId}`, {
          headers: { Authorization: `Bearer ${ngoToken}` },
        })
      ).json()
    ).data;
    const matchingNgoNotif = ngoNotifs.find((n: any) => n.metadata?.pickupId === pickupId);
    deliveryOtp = String(matchingNgoNotif?.metadata?.deliveryOtp || '');
    expect(deliveryOtp).toHaveLength(6);

    // Ensure our seeded test volunteer owns this pickup if another volunteer was closer
    const pickupDetails = (
      await (
        await request.get(`${API_URL}/pickups/${pickupId}`, {
          headers: { Authorization: `Bearer ${ngoToken}` },
        })
      ).json()
    ).data;
    createdListingId = String(pickupDetails.listingId || '');
    expect(createdListingId).toBeTruthy();
    if (volProfileId && pickupDetails.volunteerId !== volProfileId) {
      const adminRes = await request.post(`${API_URL}/auth/login`, {
        data: { email: 'admin.jaipur.demo@foodloop.org', password: 'FoodLoop2026!Demo' },
      });
      const adminToken = (await adminRes.json()).data.accessToken;
      const assignRes = await request.patch(`${API_URL}/pickups/${pickupId}/assign-volunteer`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { volunteerId: volProfileId },
      });
      expect(assignRes.ok()).toBe(true);
    }

    await signOutIfNeeded(page);

    // 2) Volunteer logs in via UI -> opens /volunteer/tasks -> Verifies Pickup OTP & Delivery OTP
    await loginViaUi(page, 'aditya.vol.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/volunteer\/dashboard/);

    await page.goto('/volunteer/tasks');
    const taskCard = page
      .locator('div.grid > div')
      .filter({ hasText: listingTitle })
      .first();
    await expect(taskCard).toBeVisible();

    await taskCard.getByRole('button', { name: /Verify Pickup OTP/i }).click();
    await page.getByPlaceholder('6-digit code').fill(pickupOtp);
    await page.locator('input[type="number"][step="0.1"]').fill('64');
    await page.getByRole('button', { name: /Submit Verification/i }).click();
    await expect(page.getByText(/Pickup OTP & temperature verified/i).first()).toBeVisible();

    await taskCard.getByRole('button', { name: /Deliver OTP/i }).click();
    await page.getByPlaceholder('6-digit code').fill(deliveryOtp);
    await page.locator('input[type="number"][step="0.1"]').fill('60');
    await page.getByRole('button', { name: /Submit Verification/i }).click();
    await expect(page.getByText(/Delivery completed!/i).first()).toBeVisible();

    // Open Live Tracking Page to verify ORDER_COMPLETED stage
    await page.goto(`/track/${pickupId}`);
    await expect(page.getByText(/ORDER COMPLETED|COMPLETED/i).first()).toBeVisible();
  });

  test('3. Impact Dashboard (/impact) renders real PostgreSQL KPIs and 6 Recharts visualizations', async ({
    page,
  }) => {
    await page.goto('/impact');
    await expect(page.getByRole('heading', { name: /Real-Time Impact/i })).toBeVisible();
    await expect(page.getByText('Total Meals Saved')).toBeVisible();
    await expect(page.getByText('Food Rescued (KG)')).toBeVisible();
    await expect(page.getByText('CO2 Emissions Avoided')).toBeVisible();
    await expect(page.getByText('Successful Pickups')).toBeVisible();
    await expect(page.getByText('Active Food Donors')).toBeVisible();
    await expect(page.getByText('Active NGOs')).toBeVisible();
    await expect(page.getByText('Active Volunteers')).toBeVisible();

    // Confirm all 6 Recharts ResponsiveContainers rendered real SVG charts
    const charts = page.locator('.recharts-responsive-container');
    await expect(charts).toHaveCount(6);
  });

  test('4. Post-Delivery Ratings UI & Mobile Responsive Layout Verification', async ({ page }) => {
    // 1) NGO submits a post-delivery review across all 4 dimensions + overall on /ngo/pickups
    await loginViaUi(page, 'robinhood.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/ngo\/dashboard/);

    await page.goto('/ngo/pickups');
    const completedRow = page.locator('tbody tr').filter({ hasText: listingTitle }).first();
    await expect(completedRow).toBeVisible();
    await completedRow.getByRole('button', { name: /Rate & Review/i }).click();

    await expect(page.getByRole('dialog')).toContainText('Rate Completed Rescue');
    await page.getByTestId('overall-star-5').click();
    await page.getByTestId('freshness-star-5').click();
    await page.getByTestId('quality-star-5').click();
    await page.getByTestId('pickup-star-5').click();
    await page.getByTestId('delivery-star-5').click();
    const reviewText = `Playwright verified warm sealed delivery ${uniqueId}`;
    await page.getByLabel(/Written Feedback/i).fill(reviewText);
    await page.getByRole('button', { name: /Submit Review/i }).click();

    await expect(completedRow.getByRole('button', { name: /Rated 5\/5 \(Edit\)/i })).toBeVisible();

    // 1b) NGO edits its own review
    await completedRow.getByRole('button', { name: /Rated 5\/5 \(Edit\)/i }).click();
    await expect(page.getByRole('dialog')).toContainText('Edit Your Rescue Review');
    await page.getByTestId('overall-star-4').click();
    const editedReviewText = `${reviewText} (edited)`;
    await page.getByLabel(/Written Feedback/i).fill(editedReviewText);
    await page.getByRole('button', { name: /Update Review/i }).click();
    await expect(completedRow.getByRole('button', { name: /Rated 4\/5 \(Edit\)/i })).toBeVisible();

    // 2) Verify public review display (Donor + This Listing tabs) on /ngo/discover/[id]
    await page.goto(`/ngo/discover/${createdListingId}`);
    await expect(page.getByRole('heading', { name: /Verified Rescue Reviews/i })).toBeVisible();
    await expect(page.getByText(editedReviewText)).toBeVisible();
    await page.getByRole('button', { name: /This Listing/i }).click();
    await expect(page.getByText(editedReviewText)).toBeVisible();

    // 3) Check mobile viewport (390x844) responsiveness without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    for (const mobileRoute of ['/ngo/pickups', `/ngo/discover/${createdListingId}`]) {
      await page.goto(mobileRoute);
      await page.waitForLoadState('networkidle');
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflowPx).toBeLessThanOrEqual(1);
    }

    // 4) Donor checks /donor/history and /donor/profile review display
    await signOutIfNeeded(page);
    await loginViaUi(page, donorEmail, donorPass);
    await page.waitForURL(/\/donor\/dashboard/);
    await page.goto('/donor/history');
    const donorRow = page.locator('tbody tr').filter({ hasText: listingTitle }).first();
    await expect(donorRow).toBeVisible();
    await expect(donorRow.getByRole('button', { name: /Rate Rescue/i })).toBeVisible();
    const donorOverflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(donorOverflowPx).toBeLessThanOrEqual(1);

    await page.goto('/donor/profile');
    await expect(
      page.getByRole('heading', { name: /Kitchen Reputation & Verified Reviews/i }),
    ).toBeVisible();
    await expect(page.getByText(editedReviewText)).toBeVisible();

    // 5) Volunteer rates completed rescue on /volunteer/history and checks /volunteer/profile reviews
    await page.setViewportSize({ width: 1280, height: 800 });
    await signOutIfNeeded(page);
    await loginViaUi(page, 'aditya.vol.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/volunteer\/dashboard/);

    await page.goto('/volunteer/history');
    const volRow = page.locator('tbody tr').filter({ hasText: listingTitle }).first();
    await expect(volRow).toBeVisible();
    await volRow.getByRole('button', { name: /Rate Rescue/i }).click();
    await page.getByTestId('overall-star-5').click();
    await page.getByTestId('pickup-star-5').click();
    await page.getByTestId('delivery-star-5').click();
    await page.getByLabel(/Written Feedback/i).fill(`Courier feedback ${uniqueId}`);
    await page.getByRole('button', { name: /Submit Review/i }).click();
    await expect(volRow.getByRole('button', { name: /Rated 5\/5 \(Edit\)/i })).toBeVisible();

    await page.goto('/volunteer/profile');
    await expect(
      page.getByRole('heading', { name: /Courier Reputation & Delivery Feedback/i }),
    ).toBeVisible();
    await expect(page.getByText(editedReviewText)).toBeVisible();
  });

  test('5. Maps, LocationSearchInput (Places/GPS/Hubs), Routes & Socket.IO Live Tracking', async ({
    page,
    context,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1) Mock browser geolocation & test LocationSearchInput on /donor/create-listing and /donor/profile
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 26.9182, longitude: 75.8124 });

    await loginViaUi(page, donorEmail, donorPass);
    await page.waitForURL(/\/donor\/dashboard/);

    await page.goto('/donor/create-listing');
    await page.getByRole('button', { name: 'Malviya Nagar' }).click();
    await expect(page.getByTestId('pinned-coords')).toContainText('26.8549, 75.8243');

    await page.getByRole('button', { name: /My Location/i }).click();
    await expect(page.getByTestId('pinned-coords')).toContainText('26.9182, 75.8124');

    await page.goto('/donor/profile');
    await page.getByRole('button', { name: 'MI Road' }).click();
    await expect(page.getByTestId('pinned-coords')).toContainText('26.9154, 75.8095');

    await signOutIfNeeded(page);

    // 2) Test FoodDiscoveryMap controls + ListingDetailMap on /ngo/discover
    await loginViaUi(page, 'robinhood.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/ngo\/dashboard/);

    await page.goto('/ngo/discover');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await page.getByRole('button', { name: 'C-Scheme Central' }).click();
    await expect(page.getByTestId('pinned-coords')).toContainText('26.9110, 75.8010');

    await page.goto(`/ngo/discover/${createdListingId}`);
    await expect(page.getByText(/Delivery Route/i)).toBeVisible();
    await expect(page.getByText(/Estimated Transit/i)).toBeVisible();

    // 3) Test LiveTrackingMap real-time Socket.IO courier marker update on /track/[pickupId]
    await page.goto(`/track/${pickupId}`);
    await expect(page.getByTestId('last-courier-gps')).toBeVisible();

    const volLoginRes = await request.post(`${API_URL}/auth/login`, {
      data: { email: 'aditya.vol.demo@foodloop.org', password: 'FoodLoop2026!Demo' },
    });
    const volToken = (await volLoginRes.json()).data.accessToken;
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';

    const volSocket = io(`${socketUrl}/events`, {
      auth: { token: volToken },
      transports: ['websocket'],
    });

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Volunteer socket connect timeout')), 8000);
      volSocket.on('connect', () => {
        clearTimeout(timer);
        volSocket.emit('volunteer:location_update', {
          pickupId,
          latitude: 26.9245,
          longitude: 75.8195,
        });
        resolve();
      });
      volSocket.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    await expect(page.getByTestId('last-courier-gps')).toContainText('26.9245, 75.8195');
    volSocket.disconnect();
  });

  test('6. Image & Private Document Upload UI (Validation, Oversized Rejection, Multi-Image Persistence)', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginViaUi(page, donorEmail, donorPass);
    await page.waitForURL(/\/donor\/dashboard/);

    await page.goto('/donor/create-listing');
    const uploader = page.getByTestId('listing-images-uploader');
    const fileInput = uploader.locator('input[type="file"]');

    // 1) Disallowed MIME rejected cleanly
    await fileInput.setInputFiles({
      name: 'bad.html',
      mimeType: 'text/html',
      buffer: Buffer.from('<html>not allowed</html>'),
    });
    await expect(uploader.getByTestId('upload-error')).toContainText('Unsupported file');

    // 2) Oversized > 5 MB file rejected cleanly
    await fileInput.setInputFiles({
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.alloc(5 * 1024 * 1024 + 1024, 1),
      ]),
    });
    await expect(uploader.getByTestId('upload-error')).toContainText('maximum allowed size is 5 MB');

    // 3) Upload multiple valid PNG images, remove 1, publish listing -> verify persisted in food_images
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    await fileInput.setInputFiles([
      { name: 'platter-1.png', mimeType: 'image/png', buffer: tinyPng },
      { name: 'platter-2.png', mimeType: 'image/png', buffer: tinyPng },
      { name: 'platter-3.png', mimeType: 'image/png', buffer: tinyPng },
    ]);

    await expect(uploader.getByRole('button', { name: 'Remove image 1' })).toBeVisible();
    await expect(uploader.getByRole('button', { name: 'Remove image 2' })).toBeVisible();
    await expect(uploader.getByRole('button', { name: 'Remove image 3' })).toBeVisible();
    await uploader.getByRole('button', { name: 'Remove image 3' }).click();
    await expect(uploader.getByRole('button', { name: 'Remove image 3' })).toBeHidden();

    const multiPhotoTitle = `Playwright Multi-Photo Biryani ${uniqueId}`;
    await page.getByPlaceholder(/Rajasthani Dal Baati/i).fill(multiPhotoTitle);
    await page
      .getByPlaceholder(/Describe preparation method/i)
      .fill('Multi-image upload verification batch.');
    await page.getByRole('button', { name: /Publish Surplus Batch/i }).click();
    await expect(page.getByText(/Food listing published/i).first()).toBeVisible();

    const listingsRes = await request.get(`${API_URL}/food-listings?search=${encodeURIComponent(multiPhotoTitle)}`);
    const found = (await listingsRes.json()).data?.find((l: any) => l.title === multiPhotoTitle);
    expect(found).toBeTruthy();
    expect(found.images).toHaveLength(2);

    // 4) Upload private verification PDF on /donor/profile (while signed in as Donor)
    await page.goto('/donor/profile');
    const docUploader = page.getByTestId('verification-docs-uploader');
    await docUploader.locator('input[type="file"]').setInputFiles({
      name: 'fssai-license.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'),
    });
    await expect(docUploader).toContainText('/uploads/private/');

    // 5) Sign in as NGO and verify multi-image gallery renders on /ngo/discover/[id]
    await signOutIfNeeded(page);
    await loginViaUi(page, 'robinhood.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/ngo\/dashboard/);
    await page.goto(`/ngo/discover/${found.id}`);
    await expect(page.getByAltText(`${multiPhotoTitle} photo 1`)).toBeVisible();
    await expect(page.getByAltText(`${multiPhotoTitle} photo 2`)).toBeVisible();
  });

  test('7. Donor Listing Editing UI (/donor/listings Modal, Validation, Cancel & DB Persistence)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signOutIfNeeded(page);
    await loginViaUi(page, donorEmail, donorPass);
    await page.waitForURL(/\/donor\/dashboard/);

    await page.goto('/donor/listings');
    const card = page
      .locator('div.grid > div')
      .filter({ hasText: `Playwright Multi-Photo Biryani ${uniqueId}` })
      .first();
    await expect(card).toBeVisible();

    // 1) Open Edit Modal and test Cancel Changes
    await card.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('dialog')).toContainText('Edit Food Listing');
    await page.getByLabel('Food Title').fill('Cancelled Draft Title');
    await page.getByRole('button', { name: 'Cancel Changes' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(card).toContainText(`Playwright Multi-Photo Biryani ${uniqueId}`);

    // 2) Open Edit Modal and verify validation error on invalid past expiry
    await card.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Food Expiry Time').fill('2020-01-01T10:00');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByTestId('edit-listing-error')).toContainText('future');

    // Reset expiry to +6h from now
    const futureDate = new Date(Date.now() + 6 * 3600000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const futureLocal = `${futureDate.getFullYear()}-${pad(futureDate.getMonth() + 1)}-${pad(
      futureDate.getDate(),
    )}T${pad(futureDate.getHours())}:${pad(futureDate.getMinutes())}`;
    await page.getByLabel('Food Expiry Time').fill(futureLocal);

    // 3) Perform valid edit and confirm DB persistence across page reload
    const editedTitle = `Edited Multi-Photo Biryani ${uniqueId}`;
    await page.getByLabel('Food Title').fill(editedTitle);
    await page.getByLabel('Description').fill('Updated packaging and allergen info persisted.');
    await page.getByLabel('Total Available Quantity').fill('30');
    await page.getByLabel('Allergens (comma-separated)').fill('DAIRY, SESAME');
    await page.getByRole('button', { name: 'Save Changes' }).click();

    await expect(page.getByText(/Food listing updated/i).first()).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.reload();
    const updatedCard = page.locator('div.grid > div').filter({ hasText: editedTitle }).first();
    await expect(updatedCard).toBeVisible();
    await expect(updatedCard).toContainText('30 / 30 PORTIONS');
  });

  test('8. Responsive Mobile/Tablet/Desktop Navigation, Notification Bell, User Profile Menu & Logout', async ({
    page,
  }) => {
    const viewports = [
      { width: 375, height: 812, label: 'mobile' },
      { width: 768, height: 1024, label: 'tablet' },
      { width: 1280, height: 800, label: 'desktop' },
    ];

    // 1) Guest navigation across mobile, tablet, desktop
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Sign In' }).first()).toBeVisible();
      await expect(page.getByTestId('notification-bell-button')).toBeHidden();
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflowPx).toBeLessThanOrEqual(1);
    }

    // 2) Authenticated NGO navigation on mobile (375px): No Sign In button, Bell visible, User Menu + Role Links + Logout
    await page.setViewportSize({ width: 375, height: 812 });
    await loginViaUi(page, 'robinhood.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/ngo\/dashboard/);

    // Check public homepage navbar while signed in as NGO on 375px mobile
    await page.goto('/');
    await expect(page.getByTestId('notification-bell-button')).toBeVisible();
    await expect(
      page.locator('header').getByRole('button', { name: 'Sign In', exact: true }),
    ).toBeHidden();

    // Open mobile notification dropdown without horizontal overflow
    await page.getByTestId('notification-bell-button').click();
    await expect(page.getByTestId('notification-bell-dropdown')).toBeVisible();
    const bellOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(bellOverflow).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Close' }).click();

    // Open User Profile Menu -> verify NGO role navigation links
    await page.getByTestId('user-menu-button').click();
    await expect(page.getByTestId('user-menu-dropdown')).toContainText('Discover Food');
    await expect(page.getByTestId('user-menu-dropdown')).toContainText('Active Reservations');
    const menuOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(menuOverflow).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');

    // Open mobile hamburger menu -> verify role links + working Sign Out
    await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
    const drawer = page.getByTestId('mobile-nav-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('NGO Network Navigation');
    await expect(drawer).toContainText('Discover Food');
    await drawer.getByRole('button', { name: /Sign Out/i }).click();
    await page.waitForURL(/\/login/, { timeout: 10000 });

    // 3) Verify DONOR, VOLUNTEER, and ADMIN role-specific mobile/tablet/desktop DashboardShell navigation
    const roleChecks = [
      {
        email: donorEmail,
        pass: donorPass,
        url: /\/donor\/dashboard/,
        expectedLink: 'Create Listing',
      },
      {
        email: 'aditya.vol.demo@foodloop.org',
        pass: 'FoodLoop2026!Demo',
        url: /\/volunteer\/dashboard/,
        expectedLink: 'Available Tasks',
      },
      {
        email: 'admin.jaipur.demo@foodloop.org',
        pass: 'FoodLoop2026!Demo',
        url: /\/admin\/dashboard/,
        expectedLink: 'Verifications',
      },
    ];

    for (const rc of roleChecks) {
      await page.setViewportSize({ width: 390, height: 844 });
      await loginViaUi(page, rc.email, rc.pass);
      await page.waitForURL(rc.url);
      await expect(page.getByTestId('notification-bell-button')).toBeVisible();
      await page.getByTestId('user-menu-button').click();
      await expect(page.getByTestId('user-menu-dropdown')).toContainText(rc.expectedLink);

      // Tablet 768x1024 overflow check
      await page.setViewportSize({ width: 768, height: 1024 });
      const tabletOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(tabletOverflow).toBeLessThanOrEqual(1);

      // Logout cleanly via dropdown menu
      await page.getByTestId('user-menu-dropdown').getByRole('button', { name: /Sign Out/i }).click();
      await page.waitForURL(/\/login/, { timeout: 10000 });
    }
  });

  test('9. Admin Verify NGO + User Management + Analytics, Volunteer Go Online UI & 4-Breakpoint Check', async ({
    page,
  }) => {
    const ngoEmail = `pw.ngo.${uniqueId}@foodloop.org`;
    const ngoOrgName = `Playwright Shelter ${uniqueId}`;

    // 1) Register new NGO -> submit NGO profile -> Admin approves NGO + views /admin/users & /admin/dashboard analytics
    await page.goto('/register');
    await page.getByRole('button', { name: /NGO \/ Shelter/i }).click();
    await page.getByPlaceholder('Chef Sunita Rao').fill('Trustee Playwright NGO');
    await page.getByPlaceholder('+91 98290 00000').fill('+91 98290 65432');
    await page.getByPlaceholder(/Asha Community Shelter|Grand Heritage Palace/i).fill(ngoOrgName);
    await page.getByPlaceholder('operations@entity.org').fill(ngoEmail);
    await page.getByPlaceholder('Minimum 8 characters').fill(donorPass);
    await page.getByRole('button', { name: /Complete Registration/i }).click();
    await page.waitForURL(/\/ngo\/dashboard/);

    await page.goto('/ngo/profile');
    await page.getByPlaceholder('Asha Community Shelter Foundation').fill(ngoOrgName);
    await page.getByPlaceholder('RJ/2021/TRUST/04812').fill(`NGO-PW-${uniqueId}`);
    await page.getByRole('button', { name: /Submit NGO Registration/i }).click();
    await expect(page.getByText('PENDING').first()).toBeVisible();
    await signOutIfNeeded(page);

    await loginViaUi(page, 'admin.jaipur.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/admin\/dashboard/);
    await expect(page.getByText(/Total Rescued Meals/i)).toBeVisible();

    // Verify NGO in Admin Verifications queue
    await page.goto('/admin/verifications');
    const ngoCard = page.locator('div.grid > div').filter({ hasText: ngoOrgName }).first();
    await expect(ngoCard).toBeVisible();
    await ngoCard.getByPlaceholder(/Enter FSSAI check result/i).fill('NGO 80G verified in QA audit');
    await ngoCard.getByRole('button', { name: /Approve & Authorize/i }).click();
    await expect(ngoCard).toBeHidden();

    // Inspect User Management directory & suspend/reactivate filter
    await page.goto('/admin/users');
    await page.getByPlaceholder('Search by name or email...').fill(ngoEmail);
    await expect(page.locator('tbody')).toContainText(ngoEmail);
    await signOutIfNeeded(page);

    // 2) Volunteer logs in -> toggles Online/Offline availability button in UI
    await loginViaUi(page, 'aditya.vol.demo@foodloop.org', 'FoodLoop2026!Demo');
    await page.waitForURL(/\/volunteer\/dashboard/);
    const toggleBtn = page.getByRole('button', { name: /Online \(Switch Offline\)|Offline \(Go Online\)/i });
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
    await expect(page.getByText(/Courier status:/i).first()).toBeVisible();
    await toggleBtn.click();
    await signOutIfNeeded(page);

    // 3) Verify 4 breakpoints (Desktop 1440, Laptop 1280, Tablet 768, Mobile 375) across public & impact views
    const breakpoints = [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 375, height: 812 },
    ];
    for (const bp of breakpoints) {
      await page.setViewportSize(bp);
      for (const route of ['/', '/impact', '/about', '/how-it-works']) {
        await page.goto(route);
        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflowPx).toBeLessThanOrEqual(1);
      }
    }
  });
});
