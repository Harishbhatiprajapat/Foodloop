import { randomBytes, scryptSync, createHash } from 'crypto';
import { eq } from 'drizzle-orm';
import { db, FoodLoopDatabase, closeDatabasePool, ensurePostgisExtension } from '../client';
import {
  users,
  donors,
  ngos,
  volunteers,
  foodListings,
  foodImages,
  reservations,
  pickups,
  pickupEvents,
  notifications,
  impactRecords,
  auditLogs,
  ratingsReviews,
} from '../schema/index';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function hashOtp(otp: string): string {
  const salt = randomBytes(8).toString('hex');
  const digest = createHash('sha256').update(`${salt}:${otp}`).digest('hex');
  return `sha256:${salt}:${digest}`;
}

export async function seedDatabase(database: FoodLoopDatabase = db) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script in NODE_ENV=production');
  }

  console.log('🌱 Starting non-destructive FOODLOOP Jaipur Demonstration Seeding...');

  await ensurePostgisExtension(database);

  // Non-destructive idempotency guard: never delete or overwrite existing records
  const existingAdmin = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, 'admin.jaipur.demo@foodloop.org'))
    .limit(1);

  if (existingAdmin.length > 0) {
    console.log('ℹ️  Demonstration seed data already present. Skipping insertion without modifying existing records.');
    return;
  }

  // Standard demonstration scrypt hash (representing password "FoodLoop2026!Demo")
  const demoPasswordHash = hashPassword('FoodLoop2026!Demo');

  // ==========================================
  // 1. SEED USERS (5 Donors, 5 NGOs, 8 Volunteers, 1 Admin)
  // ==========================================
  const donorUsersData = [
    { name: 'Chef Vikramaditya Singh', email: 'rambagh.banquets.demo@foodloop.org', phone: '+91 98290 10001' },
    { name: 'Chef Ananya Mathur', email: 'itc.rajputana.demo@foodloop.org', phone: '+91 98290 10002' },
    { name: 'Rajesh Meena', email: 'malviya.caterers.demo@foodloop.org', phone: '+91 98290 10003' },
    { name: 'Dr. Suresh Chandel', email: 'uniraj.centralmess.demo@foodloop.org', phone: '+91 98290 10004' },
    { name: 'Sunita Sharma', email: 'miroad.bakery.demo@foodloop.org', phone: '+91 98290 10005' },
  ];

  const ngoUsersData = [
    { name: 'Kavita Rathore', email: 'robinhood.jaipur.demo@foodloop.org', phone: '+91 98290 20001' },
    { name: 'Devendra Joshi', email: 'akshayapatra.jaipur.demo@foodloop.org', phone: '+91 98290 20002' },
    { name: 'Pooja Agarwal', email: 'childwelfare.jaipur.demo@foodloop.org', phone: '+91 98290 20003' },
    { name: 'Harish Gehlot', email: 'mansarovar.care.demo@foodloop.org', phone: '+91 98290 20004' },
    { name: 'Sister Grace Varghese', email: 'vaishali.annapurna.demo@foodloop.org', phone: '+91 98290 20005' },
  ];

  const volunteerUsersData = [
    { name: 'Aditya Sharma', email: 'aditya.vol.demo@foodloop.org', phone: '+91 98290 30001' },
    { name: 'Deepika Shekhawat', email: 'deepika.vol.demo@foodloop.org', phone: '+91 98290 30002' },
    { name: 'Rahul Choudhary', email: 'rahul.vol.demo@foodloop.org', phone: '+91 98290 30003' },
    { name: 'Megha Soni', email: 'megha.vol.demo@foodloop.org', phone: '+91 98290 30004' },
    { name: 'Kunal Verma', email: 'kunal.vol.demo@foodloop.org', phone: '+91 98290 30005' },
    { name: 'Priya Khandelwal', email: 'priya.vol.demo@foodloop.org', phone: '+91 98290 30006' },
    { name: 'Naveen Jain', email: 'naveen.vol.demo@foodloop.org', phone: '+91 98290 30007' },
    { name: 'Tanvi Saxena', email: 'tanvi.vol.demo@foodloop.org', phone: '+91 98290 30008' },
  ];

  const createdDonorUsers = await database
    .insert(users)
    .values(
      donorUsersData.map((u) => ({
        name: u.name,
        email: u.email,
        passwordHash: demoPasswordHash,
        phone: u.phone,
        role: 'DONOR' as const,
        isActive: true,
        emailVerified: true,
      })),
    )
    .returning();

  const createdNgoUsers = await database
    .insert(users)
    .values(
      ngoUsersData.map((u) => ({
        name: u.name,
        email: u.email,
        passwordHash: demoPasswordHash,
        phone: u.phone,
        role: 'NGO' as const,
        isActive: true,
        emailVerified: true,
      })),
    )
    .returning();

  const createdVolunteerUsers = await database
    .insert(users)
    .values(
      volunteerUsersData.map((u) => ({
        name: u.name,
        email: u.email,
        passwordHash: demoPasswordHash,
        phone: u.phone,
        role: 'VOLUNTEER' as const,
        isActive: true,
        emailVerified: true,
      })),
    )
    .returning();

  const [createdAdminUser] = await database
    .insert(users)
    .values({
      name: 'Chief Operations Administrator',
      email: 'admin.jaipur.demo@foodloop.org',
      passwordHash: demoPasswordHash,
      phone: '+91 98290 99999',
      role: 'ADMIN',
      isActive: true,
      emailVerified: true,
    })
    .returning();

  // ==========================================
  // 2. SEED DONORS (5 Verified Jaipur Donors)
  // ==========================================
  const donorProfiles = [
    {
      userId: createdDonorUsers[0].id,
      businessName: 'Rambagh Heritage Banquets (Demo)',
      businessType: 'HOTEL',
      description: 'Luxury heritage hotel banqueting facility. ISO 22000 certified cold-chain.',
      address: 'Bhawani Singh Road, C-Scheme, Jaipur, Rajasthan 302005',
      location: { longitude: 75.808, latitude: 26.8979 },
      fssaiLicenseNumber: 'FSSAI-12224027000101',
      averageRating: 4.9,
      totalRescues: 42,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdDonorUsers[1].id,
      businessName: 'ITC Rajputana Kitchens (Demo)',
      businessType: 'HOTEL',
      description: 'Five-star culinary operation with rapid blast chiller thermal storage.',
      address: 'Palace Road, Gopalbari, Jaipur, Rajasthan 302006',
      location: { longitude: 75.7925, latitude: 26.92 },
      fssaiLicenseNumber: 'FSSAI-12224027000202',
      averageRating: 4.85,
      totalRescues: 36,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdDonorUsers[2].id,
      businessName: 'Malviya Nagar Gourmet Caterers (Demo)',
      businessType: 'CATERER',
      description: 'Premium event and wedding catering kitchen with daily surplus batch tracking.',
      address: 'Sector 4, Malviya Nagar, Jaipur, Rajasthan 302017',
      location: { longitude: 75.8164, latitude: 26.853 },
      fssaiLicenseNumber: 'FSSAI-12224027000303',
      averageRating: 4.7,
      totalRescues: 28,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdDonorUsers[3].id,
      businessName: 'University of Rajasthan Central Dining (Demo)',
      businessType: 'CAMPUS_MESS',
      description: 'Large-scale student and faculty food facility preparing vegetarian wholesome meals.',
      address: 'Jawaharlal Nehru Marg, Jaipur, Rajasthan 302004',
      location: { longitude: 75.8152, latitude: 26.8854 },
      fssaiLicenseNumber: 'FSSAI-12224027000404',
      averageRating: 4.8,
      totalRescues: 54,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdDonorUsers[4].id,
      businessName: 'MI Road Artisan Bakery (Demo)',
      businessType: 'BAKERY',
      description: 'Daily fresh sourdough, brioche and multigrain rolls baked in European stone ovens.',
      address: 'Mirza Ismail Road, Jayanti Market, Jaipur, Rajasthan 302001',
      location: { longitude: 75.8105, latitude: 26.918 },
      fssaiLicenseNumber: 'FSSAI-12224027000505',
      averageRating: 4.95,
      totalRescues: 61,
      verificationStatus: 'VERIFIED' as const,
    },
  ];

  const createdDonors = await database.insert(donors).values(donorProfiles).returning();

  // ==========================================
  // 3. SEED NGOS (5 Verified Jaipur Shelters)
  // ==========================================
  const ngoProfiles = [
    {
      userId: createdNgoUsers[0].id,
      organizationName: 'Robin Hood Army Jaipur Central (Demo)',
      registrationNumber: 'RJ/2019/RHA/00142',
      darpanId: 'RJ/2019/0142001',
      description: 'Volunteer-driven network distributing hot cooked food to night shelters.',
      address: 'Subhash Marg, C-Scheme, Jaipur, Rajasthan 302001',
      location: { longitude: 75.801, latitude: 26.911 },
      serviceRadiusKm: 12.0,
      ngoCapacityMealsPerDay: 350,
      foodRequirements: ['COOKED_MEALS', 'BAKERY'],
      averageRating: 4.9,
      totalRescues: 64,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdNgoUsers[1].id,
      organizationName: 'Akshaya Patra Community Relief Jaipur (Demo)',
      registrationNumber: 'RJ/2018/APF/00981',
      darpanId: 'RJ/2018/0098102',
      description: 'Dedicated to eliminating classroom and community hunger across Jaipur schools.',
      address: 'Mahal Road, Jagatpura, Jaipur, Rajasthan 302017',
      location: { longitude: 75.856, latitude: 26.8242 },
      serviceRadiusKm: 15.0,
      ngoCapacityMealsPerDay: 500,
      foodRequirements: ['COOKED_MEALS', 'RAW_PRODUCE'],
      averageRating: 4.95,
      totalRescues: 92,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdNgoUsers[2].id,
      organizationName: 'Jaipur Child Welfare Care Foundation (Demo)',
      registrationNumber: 'RJ/2021/JCW/04812',
      darpanId: 'RJ/2021/0481203',
      description: 'Shelter providing nutritious meals, milk, and bakery goods for underprivileged youth.',
      address: 'Govind Marg, Adarsh Nagar, Jaipur, Rajasthan 302004',
      location: { longitude: 75.834, latitude: 26.9025 },
      serviceRadiusKm: 8.0,
      ngoCapacityMealsPerDay: 180,
      foodRequirements: ['DAIRY', 'BAKERY', 'COOKED_MEALS'],
      averageRating: 4.85,
      totalRescues: 31,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdNgoUsers[3].id,
      organizationName: 'Mansarovar Senior Care & Community Dining (Demo)',
      registrationNumber: 'RJ/2020/MSC/03120',
      darpanId: 'RJ/2020/0312004',
      description: 'Assisted care home and neighborhood soup kitchen for vulnerable seniors.',
      address: 'Madhyam Marg, Sector 5, Mansarovar, Jaipur, Rajasthan 302020',
      location: { longitude: 75.765, latitude: 26.858 },
      serviceRadiusKm: 10.0,
      ngoCapacityMealsPerDay: 150,
      foodRequirements: ['COOKED_MEALS'],
      averageRating: 4.8,
      totalRescues: 27,
      verificationStatus: 'VERIFIED' as const,
    },
    {
      userId: createdNgoUsers[4].id,
      organizationName: 'Vaishali Annapurna Food Bank (Demo)',
      registrationNumber: 'RJ/2022/VAF/05921',
      darpanId: 'RJ/2022/0592105',
      description: 'Community pantry and refrigerated redistribution node in western Jaipur.',
      address: 'Amrapali Marg, Vaishali Nagar, Jaipur, Rajasthan 302021',
      location: { longitude: 75.742, latitude: 26.9125 },
      serviceRadiusKm: 9.0,
      ngoCapacityMealsPerDay: 220,
      foodRequirements: ['RAW_PRODUCE', 'PACKAGED_GOODS', 'COOKED_MEALS'],
      averageRating: 4.75,
      totalRescues: 19,
      verificationStatus: 'VERIFIED' as const,
    },
  ];

  const createdNgos = await database.insert(ngos).values(ngoProfiles).returning();

  // ==========================================
  // 4. SEED VOLUNTEERS (8 Jaipur Couriers)
  // ==========================================
  const now = new Date();
  const volunteerProfiles = [
    {
      userId: createdVolunteerUsers[0].id,
      vehicleType: 'E_BIKE' as const,
      isAvailable: true,
      isVerified: true,
      currentLocation: { longitude: 75.805, latitude: 26.905 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: true,
      averageRating: 4.98,
      totalRescues: 28,
    },
    {
      userId: createdVolunteerUsers[1].id,
      vehicleType: 'BICYCLE' as const,
      isAvailable: true,
      isVerified: true,
      currentLocation: { longitude: 75.812, latitude: 26.915 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: true,
      averageRating: 4.92,
      totalRescues: 45,
    },
    {
      userId: createdVolunteerUsers[2].id,
      vehicleType: 'SCOOTER' as const,
      isAvailable: true,
      isVerified: true,
      currentLocation: { longitude: 75.82, latitude: 26.86 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: true,
      averageRating: 4.88,
      totalRescues: 19,
    },
    {
      userId: createdVolunteerUsers[3].id,
      vehicleType: 'E_BIKE' as const,
      isAvailable: false,
      isVerified: true,
      currentLocation: { longitude: 75.78, latitude: 26.89 },
      lastLocationUpdatedAt: new Date(now.getTime() - 1800000),
      thermalTransportCapable: true,
      averageRating: 4.9,
      totalRescues: 14,
    },
    {
      userId: createdVolunteerUsers[4].id,
      vehicleType: 'CAR' as const,
      isAvailable: true,
      isVerified: true,
      currentLocation: { longitude: 75.84, latitude: 26.83 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: true,
      averageRating: 4.95,
      totalRescues: 33,
    },
    {
      userId: createdVolunteerUsers[5].id,
      vehicleType: 'SCOOTER' as const,
      isAvailable: true,
      isVerified: true,
      currentLocation: { longitude: 75.75, latitude: 26.91 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: false,
      averageRating: 4.75,
      totalRescues: 11,
    },
    {
      userId: createdVolunteerUsers[6].id,
      vehicleType: 'VAN' as const,
      isAvailable: true,
      isVerified: true,
      currentLocation: { longitude: 75.81, latitude: 26.87 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: true,
      averageRating: 4.99,
      totalRescues: 52,
    },
    {
      userId: createdVolunteerUsers[7].id,
      vehicleType: 'WALKING' as const,
      isAvailable: true,
      isVerified: false,
      currentLocation: { longitude: 75.81, latitude: 26.918 },
      lastLocationUpdatedAt: now,
      thermalTransportCapable: false,
      averageRating: 4.6,
      totalRescues: 6,
    },
  ];

  const createdVolunteers = await database.insert(volunteers).values(volunteerProfiles).returning();

  // ==========================================
  // 5. SEED FOOD LISTINGS (15 Food Listings)
  // ==========================================
  const listingData = [
    // Donor 1 (Rambagh Heritage Banquets)
    {
      donorId: createdDonors[0].id,
      title: 'Royal Wedding Feast Surplus: Paneer Makhani & Pulao (Demo)',
      description: 'Chilled in food-grade thermal containers immediately following banquet dinner service.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Rice & Curry',
      quantity: 65,
      remainingQuantity: 65,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'HALAL'],
      storageRequirement: 'REFRIGERATED' as const,
      initialTemperatureCelsius: 3.8,
      availableFrom: new Date(now.getTime() - 3600000),
      pickupWindowEnd: new Date(now.getTime() + 4.5 * 3600000),
      expiryAt: new Date(now.getTime() + 6 * 3600000),
      pickupAddress: createdDonors[0].address,
      location: createdDonors[0].location!,
      storageInstructions: 'Maintain temperature below 4°C during courier transit.',
      allergens: ['DAIRY'],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[0].id,
      title: 'Buffet Tandoori Breads & Naan Baskets (Demo)',
      description: 'Sealed kraft paper bakery packs, baked 2 hours ago under sanitary supervision.',
      foodCategory: 'BAKERY' as const,
      foodType: 'Bread',
      quantity: 80,
      remainingQuantity: 80,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN'],
      storageRequirement: 'ROOM_TEMPERATURE' as const,
      initialTemperatureCelsius: 24.0,
      availableFrom: new Date(now.getTime() - 7200000),
      pickupWindowEnd: new Date(now.getTime() + 6 * 3600000),
      expiryAt: new Date(now.getTime() + 8 * 3600000),
      pickupAddress: createdDonors[0].address,
      location: createdDonors[0].location!,
      storageInstructions: 'Dry room temperature holding.',
      allergens: ['GLUTEN'],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[0].id,
      title: 'Steamed Basmati Rice & Dal Tadka (Demo)',
      description: 'Vacuum sealed catering steel containers held at constant hot-holding standards.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Rice & Lentils',
      quantity: 50,
      remainingQuantity: 0,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'VEGAN', 'GLUTEN_FREE'],
      storageRequirement: 'HOT_HOLDING' as const,
      initialTemperatureCelsius: 66.5,
      availableFrom: new Date(now.getTime() - 90000000),
      pickupWindowEnd: new Date(now.getTime() - 84000000),
      expiryAt: new Date(now.getTime() - 80000000),
      pickupAddress: createdDonors[0].address,
      location: createdDonors[0].location!,
      storageInstructions: 'Hot-holding minimum 63°C.',
      allergens: [],
      isUrgent: false,
      status: 'DELIVERED' as const,
    },

    // Donor 2 (ITC Rajputana Kitchens)
    {
      donorId: createdDonors[1].id,
      title: 'Corporate Conference Lunch Buffet: Dal Makhani & Jeera Rice (Demo)',
      description: 'Blast chilled post-seminar lunch dishes in stainless sanitized gastros.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Buffet Service',
      quantity: 75,
      remainingQuantity: 75,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN'],
      storageRequirement: 'REFRIGERATED' as const,
      initialTemperatureCelsius: 3.5,
      availableFrom: new Date(now.getTime() - 3600000),
      pickupWindowEnd: new Date(now.getTime() + 4 * 3600000),
      expiryAt: new Date(now.getTime() + 5 * 3600000),
      pickupAddress: createdDonors[1].address,
      location: createdDonors[1].location!,
      storageInstructions: 'Refrigerated transit required.',
      allergens: ['DAIRY'],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[1].id,
      title: 'Fresh Vegetable Salads with Lemon Dressing (Demo)',
      description: 'Crisp cucumbers, tomatoes, carrots packed in sterile 1kg tubs.',
      foodCategory: 'RAW_PRODUCE' as const,
      foodType: 'Salad',
      quantity: 30,
      remainingQuantity: 30,
      quantityUnit: 'KG',
      dietaryTags: ['VEGETARIAN', 'VEGAN', 'GLUTEN_FREE'],
      storageRequirement: 'REFRIGERATED' as const,
      initialTemperatureCelsius: 4.0,
      availableFrom: new Date(now.getTime() - 5400000),
      pickupWindowEnd: new Date(now.getTime() + 5.5 * 3600000),
      expiryAt: new Date(now.getTime() + 7 * 3600000),
      pickupAddress: createdDonors[1].address,
      location: createdDonors[1].location!,
      storageInstructions: 'Cold storage below 4°C.',
      allergens: [],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[1].id,
      title: 'Continental Pastries & Croissants (Demo)',
      description: 'Morning breakfast surplus pastries in food-grade trays.',
      foodCategory: 'BAKERY' as const,
      foodType: 'Pastries',
      quantity: 45,
      remainingQuantity: 0,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN'],
      storageRequirement: 'ROOM_TEMPERATURE' as const,
      initialTemperatureCelsius: 22.0,
      availableFrom: new Date(now.getTime() - 180000000),
      pickupWindowEnd: new Date(now.getTime() - 170000000),
      expiryAt: new Date(now.getTime() - 160000000),
      pickupAddress: createdDonors[1].address,
      location: createdDonors[1].location!,
      storageInstructions: 'Store in dry cool space.',
      allergens: ['GLUTEN', 'DAIRY'],
      isUrgent: false,
      status: 'DELIVERED' as const,
    },

    // Donor 3 (Malviya Nagar Gourmet Caterers)
    {
      donorId: createdDonors[2].id,
      title: 'Rajasthani Gatta Curry & Missi Roti (Demo)',
      description: 'Prepared for evening dinner event, unserved surplus packed immediately.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Traditional Meals',
      quantity: 60,
      remainingQuantity: 60,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN'],
      storageRequirement: 'HOT_HOLDING' as const,
      initialTemperatureCelsius: 64.0,
      availableFrom: new Date(now.getTime() - 1800000),
      pickupWindowEnd: new Date(now.getTime() + 1.5 * 3600000),
      expiryAt: new Date(now.getTime() + 2 * 3600000),
      pickupAddress: createdDonors[2].address,
      location: createdDonors[2].location!,
      storageInstructions: 'Thermal insulated transport.',
      allergens: ['DAIRY'],
      isUrgent: true,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[2].id,
      title: 'Mixed Vegetable Biryani with Raita (Demo)',
      description: 'Sealed insulated 25-liter thermoware container.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Biryani',
      quantity: 90,
      remainingQuantity: 0,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'HALAL'],
      storageRequirement: 'HOT_HOLDING' as const,
      initialTemperatureCelsius: 65.0,
      availableFrom: new Date(now.getTime() - 270000000),
      pickupWindowEnd: new Date(now.getTime() - 260000000),
      expiryAt: new Date(now.getTime() - 250000000),
      pickupAddress: createdDonors[2].address,
      location: createdDonors[2].location!,
      storageInstructions: 'Hot transport 65°C.',
      allergens: ['DAIRY'],
      isUrgent: false,
      status: 'DELIVERED' as const,
    },
    {
      donorId: createdDonors[2].id,
      title: 'Uncut Seasonal Melons & Apples (Demo)',
      description: 'Surplus catering raw fruit display boxes, washed and undamaged.',
      foodCategory: 'RAW_PRODUCE' as const,
      foodType: 'Fruit Boxes',
      quantity: 40,
      remainingQuantity: 40,
      quantityUnit: 'KG',
      dietaryTags: ['VEGETARIAN', 'VEGAN', 'GLUTEN_FREE', 'DAIRY_FREE'],
      storageRequirement: 'ROOM_TEMPERATURE' as const,
      initialTemperatureCelsius: 21.0,
      availableFrom: new Date(now.getTime() - 3600000),
      pickupWindowEnd: new Date(now.getTime() + 18 * 3600000),
      expiryAt: new Date(now.getTime() + 24 * 3600000),
      pickupAddress: createdDonors[2].address,
      location: createdDonors[2].location!,
      storageInstructions: 'Ambient temperature.',
      allergens: [],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },

    // Donor 4 (University of Rajasthan Central Mess)
    {
      donorId: createdDonors[3].id,
      title: 'Student Dining Lunch Surplus: Rajma & Steamed Rice (Demo)',
      description: 'Standard institutional food-safety batch cooked today at 11:30 AM.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Institutional Lunch',
      quantity: 120,
      remainingQuantity: 120,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'VEGAN', 'GLUTEN_FREE'],
      storageRequirement: 'HOT_HOLDING' as const,
      initialTemperatureCelsius: 67.2,
      availableFrom: new Date(now.getTime() - 3600000),
      pickupWindowEnd: new Date(now.getTime() + 3 * 3600000),
      expiryAt: new Date(now.getTime() + 4 * 3600000),
      pickupAddress: createdDonors[3].address,
      location: createdDonors[3].location!,
      storageInstructions: 'Hot-holding insulated carriers.',
      allergens: [],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[3].id,
      title: 'Nutritious Vegetable Khichdi (Demo)',
      description: 'Gentle, wholesome khichdi prepared with lentils and fresh spinach.',
      foodCategory: 'COOKED_MEALS' as const,
      foodType: 'Lentils & Rice',
      quantity: 70,
      remainingQuantity: 0,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE'],
      storageRequirement: 'HOT_HOLDING' as const,
      initialTemperatureCelsius: 65.5,
      availableFrom: new Date(now.getTime() - 360000000),
      pickupWindowEnd: new Date(now.getTime() - 350000000),
      expiryAt: new Date(now.getTime() - 340000000),
      pickupAddress: createdDonors[3].address,
      location: createdDonors[3].location!,
      storageInstructions: 'Immediate thermal dispatch.',
      allergens: [],
      isUrgent: false,
      status: 'DELIVERED' as const,
    },
    {
      donorId: createdDonors[3].id,
      title: 'Fresh Packaged Paneer Blocks & Curd (Demo)',
      description: 'Cold storage surplus dairy from local cooperative dairy supply.',
      foodCategory: 'DAIRY' as const,
      foodType: 'Dairy Items',
      quantity: 25,
      remainingQuantity: 25,
      quantityUnit: 'KG',
      dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE'],
      storageRequirement: 'REFRIGERATED' as const,
      initialTemperatureCelsius: 3.1,
      availableFrom: new Date(now.getTime() - 7200000),
      pickupWindowEnd: new Date(now.getTime() + 14 * 3600000),
      expiryAt: new Date(now.getTime() + 18 * 3600000),
      pickupAddress: createdDonors[3].address,
      location: createdDonors[3].location!,
      storageInstructions: 'Chilled at 2°C to 4°C.',
      allergens: ['DAIRY'],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },

    // Donor 5 (MI Road Artisan Bakery)
    {
      donorId: createdDonors[4].id,
      title: 'Artisan Country Sourdough Batards (Demo)',
      description: 'Baked at dawn today, natural fermentation bread with long shelf life.',
      foodCategory: 'BAKERY' as const,
      foodType: 'Loaves',
      quantity: 40,
      remainingQuantity: 40,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'VEGAN', 'DAIRY_FREE'],
      storageRequirement: 'ROOM_TEMPERATURE' as const,
      initialTemperatureCelsius: 23.0,
      availableFrom: new Date(now.getTime() - 10800000),
      pickupWindowEnd: new Date(now.getTime() + 12 * 3600000),
      expiryAt: new Date(now.getTime() + 16 * 3600000),
      pickupAddress: createdDonors[4].address,
      location: createdDonors[4].location!,
      storageInstructions: 'Store dry at room temperature.',
      allergens: ['GLUTEN'],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
    {
      donorId: createdDonors[4].id,
      title: 'Multigrain Dinner Rolls & Pav Buns (Demo)',
      description: 'Sealed batches of 12 rolls each in craft packaging.',
      foodCategory: 'BAKERY' as const,
      foodType: 'Buns',
      quantity: 110,
      remainingQuantity: 0,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN'],
      storageRequirement: 'ROOM_TEMPERATURE' as const,
      initialTemperatureCelsius: 23.5,
      availableFrom: new Date(now.getTime() - 450000000),
      pickupWindowEnd: new Date(now.getTime() - 440000000),
      expiryAt: new Date(now.getTime() - 430000000),
      pickupAddress: createdDonors[4].address,
      location: createdDonors[4].location!,
      storageInstructions: 'Dry storage.',
      allergens: ['GLUTEN'],
      isUrgent: false,
      status: 'DELIVERED' as const,
    },
    {
      donorId: createdDonors[4].id,
      title: 'Assorted Sandwich Loaves & Baguettes (Demo)',
      description: 'Sliced sandwich bread loaves ideal for shelter tea & meal distribution.',
      foodCategory: 'BAKERY' as const,
      foodType: 'Loaves',
      quantity: 35,
      remainingQuantity: 35,
      quantityUnit: 'PORTIONS',
      dietaryTags: ['VEGETARIAN', 'VEGAN'],
      storageRequirement: 'ROOM_TEMPERATURE' as const,
      initialTemperatureCelsius: 22.5,
      availableFrom: new Date(now.getTime() - 3600000),
      pickupWindowEnd: new Date(now.getTime() + 16 * 3600000),
      expiryAt: new Date(now.getTime() + 20 * 3600000),
      pickupAddress: createdDonors[4].address,
      location: createdDonors[4].location!,
      storageInstructions: 'Dry storage.',
      allergens: ['GLUTEN'],
      isUrgent: false,
      status: 'AVAILABLE' as const,
    },
  ];

  const createdListings = await database.insert(foodListings).values(listingData).returning();

  // Seed sample images for the first 3 listings
  await database.insert(foodImages).values([
    {
      listingId: createdListings[0].id,
      imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
      isPrimary: true,
    },
    {
      listingId: createdListings[1].id,
      imageUrl: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80',
      isPrimary: true,
    },
    {
      listingId: createdListings[3].id,
      imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80',
      isPrimary: true,
    },
  ]);

  // ==========================================
  // 6. SEED RESERVATIONS (5 Completed Reservations)
  // ==========================================
  const deliveredListingIndices = [2, 5, 7, 10, 13];
  const reservationData = deliveredListingIndices.map((listingIdx, i) => {
    const listing = createdListings[listingIdx];
    const targetNgo = createdNgos[i % createdNgos.length];
    return {
      listingId: listing.id,
      ngoId: targetNgo.id,
      reservedQuantity: listing.quantity,
      notes: 'Demonstration completed community food rescue batch',
      status: 'COMPLETED' as const,
      reservedAt: new Date(now.getTime() - 86400000 * (i + 1)),
      expiresAt: new Date(now.getTime() - 86400000 * (i + 1) + 4 * 3600000),
    };
  });

  const createdReservations = await database.insert(reservations).values(reservationData).returning();

  // ==========================================
  // 7. SEED PICKUPS (3 Completed Pickups with Hashed OTPs & Route Telemetry)
  // ==========================================
  const pickupData = [0, 1, 2].map((i) => {
    const res = createdReservations[i];
    const vol = createdVolunteers[i];
    const targetNgo = createdNgos[i % createdNgos.length];
    const pickupTime = new Date(now.getTime() - 86400000 * (i + 1) + 1800000);
    const deliveryTime = new Date(now.getTime() - 86400000 * (i + 1) + 3600000);

    return {
      reservationId: res.id,
      volunteerId: vol.id,
      pickupOtpHash: hashOtp(`OTP_PICK_${100000 + i * 1111}`),
      deliveryOtpHash: hashOtp(`OTP_DELV_${200000 + i * 2222}`),
      pickupVerifiedAt: pickupTime,
      deliveryVerifiedAt: deliveryTime,
      pickupStatus: 'COMPLETED' as const,
      estimatedDistanceKm: 3.4 + i * 1.1,
      estimatedDurationMin: 18 + i * 5,
      etaAt: deliveryTime,
      currentLat: targetNgo.location?.latitude ?? 26.911,
      currentLng: targetNgo.location?.longitude ?? 75.801,
      assignedAt: new Date(now.getTime() - 86400000 * (i + 1)),
      completedAt: deliveryTime,
    };
  });

  const createdPickups = await database.insert(pickups).values(pickupData).returning();

  // Seed Pickup Events for each completed pickup
  for (let i = 0; i < createdPickups.length; i++) {
    const p = createdPickups[i];
    await database.insert(pickupEvents).values([
      {
        pickupId: p.id,
        eventType: 'DISPATCHED',
        latitude: 26.8979,
        longitude: 75.808,
        temperatureCelsius: 4.1,
        notes: 'Volunteer courier en route to donor kitchen',
      },
      {
        pickupId: p.id,
        eventType: 'TEMPERATURE_CHECK_PASS',
        latitude: 26.8979,
        longitude: 75.808,
        temperatureCelsius: 4.2,
        notes: 'Food core temperature verified at donor loading dock',
      },
      {
        pickupId: p.id,
        eventType: 'PICKED_UP',
        latitude: 26.905,
        longitude: 75.804,
        temperatureCelsius: 4.3,
        notes: 'Pickup OTP verified and sealed in insulated carrier',
      },
      {
        pickupId: p.id,
        eventType: 'DELIVERED',
        latitude: 26.911,
        longitude: 75.801,
        temperatureCelsius: 4.6,
        notes: 'Delivery OTP verified at shelter kitchen intake',
      },
    ]);
  }

  // ==========================================
  // 8. SEED IMPACT RECORDS (for completed donations)
  // ==========================================
  const impactData = createdReservations.map((res, i) => {
    const portions = res.reservedQuantity;
    const weightKg = portions * 0.45;
    const co2Kg = weightKg * 2.5;
    const waterLiters = weightKg * 1200;

    return {
      listingId: res.listingId,
      reservationId: res.id,
      mealsSaved: Math.round(portions),
      foodWeightKg: Math.round(weightKg * 10) / 10,
      estimatedCo2AvoidedKg: Math.round(co2Kg * 10) / 10,
      waterSavedLiters: Math.round(waterLiters),
      calculationMethod: 'IPCC_FOOD_WASTE_V2',
      recordedAt: new Date(now.getTime() - 86400000 * (i + 1) + 4000000),
    };
  });

  await database.insert(impactRecords).values(impactData);

  // ==========================================
  // 9. SEED RATINGS, NOTIFICATIONS & AUDIT LOGS
  // ==========================================
  await database.insert(ratingsReviews).values([
    {
      reservationId: createdReservations[0].id,
      reviewerUserId: createdNgoUsers[0].id,
      targetDonorId: createdDonors[0].id,
      targetVolunteerId: createdVolunteers[0].id,
      rating: 5,
      foodFreshnessRating: 5,
      timelinessRating: 5,
      comment: 'Hot-holding containers maintained exact temperature and arrived ahead of ETA.',
    },
    {
      reservationId: createdReservations[1].id,
      reviewerUserId: createdNgoUsers[1].id,
      targetDonorId: createdDonors[1].id,
      targetVolunteerId: createdVolunteers[1].id,
      rating: 5,
      foodFreshnessRating: 5,
      timelinessRating: 4,
      comment: 'Clean sealed bakery trays, seamless handoff at shelter gate.',
    },
  ]);

  await database.insert(notifications).values([
    {
      userId: createdNgoUsers[0].id,
      title: 'Urgent Surplus Batch Nearby (Demo)',
      message: 'Malviya Nagar Gourmet Caterers published 60 portions of Rajasthani Gatta Curry expiring in 2 hours.',
      notificationType: 'URGENT_EXPIRY_ALERT',
      actionUrl: '/ngo/discover',
      isRead: false,
    },
    {
      userId: createdDonorUsers[0].id,
      title: 'ESG Impact Certificate Updated (Demo)',
      message: 'Your Steamed Basmati Rice & Dal Tadka rescue prevented 56.3 kg CO2e.',
      notificationType: 'DELIVERY_COMPLETED',
      actionUrl: '/donor/history',
      isRead: true,
      readAt: now,
    },
  ]);

  await database.insert(auditLogs).values([
    {
      userId: createdDonorUsers[0].id,
      action: 'LISTING_PUBLISHED',
      entityType: 'food_listings',
      entityId: createdListings[0].id,
      metadata: { portions: 65, category: 'COOKED_MEALS', donor: 'Rambagh Banquets' },
    },
    {
      userId: createdNgoUsers[0].id,
      action: 'RESERVATION_CONFIRMED',
      entityType: 'reservations',
      entityId: createdReservations[0].id,
      metadata: { ngo: 'Robin Hood Army Jaipur', status: 'COMPLETED' },
    },
    {
      userId: createdVolunteerUsers[0].id,
      action: 'PICKUP_COMPLETED',
      entityType: 'pickups',
      entityId: createdPickups[0].id,
      metadata: { tempCelsius: 4.6, transitMinutes: 28 },
    },
    {
      userId: createdAdminUser.id,
      action: 'SEED_INITIALIZED',
      entityType: 'system',
      metadata: { region: 'Jaipur', environment: process.env.NODE_ENV || 'development' },
    },
  ]);

  console.log('✅ Demonstration seed completed successfully for Jaipur region:');
  console.log(`   - ${createdDonorUsers.length} Donors`);
  console.log(`   - ${createdNgoUsers.length} NGOs`);
  console.log(`   - ${createdVolunteerUsers.length} Volunteers`);
  console.log(`   - ${createdListings.length} Food Listings`);
  console.log(`   - ${createdReservations.length} Reservations`);
  console.log(`   - ${createdPickups.length} Pickups with thermal telemetry events`);
}

// Allow direct execution: `npx tsx packages/database/src/seeds/seed.ts`
if (require.main === module) {
  seedDatabase()
    .then(async () => {
      console.log('🌱 Seeding process complete.');
      await closeDatabasePool();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('❌ Seeding failed:', err);
      await closeDatabasePool();
      process.exit(1);
    });
}
