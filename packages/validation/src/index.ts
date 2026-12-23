import { z } from 'zod';

export const UserRoleSchema = z.enum(['DONOR', 'NGO', 'VOLUNTEER', 'ADMIN']);

export const DonorCategorySchema = z.enum([
  'RESTAURANT',
  'HOTEL',
  'HOSTEL',
  'CATERER',
  'CAMPUS_MESS',
  'EVENT_ORGANIZER',
  'SUPERMARKET',
  'BAKERY',
]);

export const FoodCategorySchema = z.enum([
  'COOKED_MEALS',
  'RAW_PRODUCE',
  'BAKERY',
  'PACKAGED_GOODS',
  'DAIRY',
  'BEVERAGES',
]);

export const DietaryTagSchema = z.enum([
  'VEGETARIAN',
  'VEGAN',
  'HALAL',
  'KOSHER',
  'GLUTEN_FREE',
  'NUT_FREE',
  'DAIRY_FREE',
]);

export const StorageRequirementSchema = z.enum([
  'HOT_HOLDING',
  'REFRIGERATED',
  'FROZEN',
  'ROOM_TEMPERATURE',
]);

export const QuantityUnitSchema = z.enum([
  'PORTIONS',
  'KG',
  'LITERS',
  'BOXES',
  'TRAYS',
]);

export const GeoLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  formattedAddress: z.string().min(5, 'Address is too short'),
  city: z.string().min(2),
  state: z.string().min(2),
  postalCode: z.string().min(3),
  country: z.string().default('India'),
});

export const CreateFoodListingSchema = z.object({
  title: z.string().min(5, 'Title must be at least 5 characters').max(100),
  description: z.string().min(15, 'Please provide detailed food description').max(1000),
  category: FoodCategorySchema,
  dietaryTags: z.array(DietaryTagSchema).default([]),
  storageRequirement: StorageRequirementSchema,
  quantityValue: z.number().positive('Quantity must be greater than zero'),
  quantityUnit: QuantityUnitSchema,
  estimatedServings: z.number().int().positive('Estimated servings must be at least 1'),
  cookedAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime({ message: 'Valid expiration timestamp required' }),
  pickupWindowStart: z.string().datetime(),
  pickupWindowEnd: z.string().datetime(),
  pickupLocation: GeoLocationSchema,
  handlingInstructions: z.string().max(500).optional(),
  packagingDetails: z.string().max(250).optional(),
  temperatureCelsius: z.number().min(-25).max(100).optional(),
  images: z.array(z.string().url()).default([]),
});

export const RegisterUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2, 'Full name required'),
  role: UserRoleSchema,
  phone: z.string().min(10, 'Valid phone number required').optional(),
  organizationName: z.string().optional(),
  donorCategory: DonorCategorySchema.optional(),
  location: GeoLocationSchema.optional(),
});

export const LoginUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password is required'),
});

export const CreateReservationSchema = z.object({
  listingId: z.string().uuid('Invalid listing identifier'),
  requestedPortions: z.number().int().positive('Portions must be at least 1'),
  notes: z.string().max(500).optional(),
});

export type CreateFoodListingInput = z.infer<typeof CreateFoodListingSchema>;
export type RegisterUserInput = z.infer<typeof RegisterUserSchema>;
export type LoginUserInput = z.infer<typeof LoginUserSchema>;
export type CreateReservationInput = z.infer<typeof CreateReservationSchema>;

