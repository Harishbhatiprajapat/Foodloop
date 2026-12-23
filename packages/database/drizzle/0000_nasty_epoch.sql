CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('DONOR', 'NGO', 'VOLUNTEER', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('PENDING', 'VERIFIED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."vehicle_type" AS ENUM('WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN');--> statement-breakpoint
CREATE TYPE "public"."food_category" AS ENUM('COOKED_MEALS', 'RAW_PRODUCE', 'BAKERY', 'PACKAGED_GOODS', 'DAIRY', 'BEVERAGES');--> statement-breakpoint
CREATE TYPE "public"."food_listing_status" AS ENUM('AVAILABLE', 'RESERVED', 'PICKUP_ASSIGNED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."reservation_status" AS ENUM('PENDING', 'CONFIRMED', 'ASSIGNED_TO_VOLUNTEER', 'PICKED_UP', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."pickup_status" AS ENUM('SCHEDULED', 'EN_ROUTE', 'IN_INSPECTION', 'COMPLETED', 'REJECTED_TEMPERATURE');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"phone" varchar(25),
	"role" "user_role" DEFAULT 'DONOR' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "donors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"business_name" varchar(255) NOT NULL,
	"business_type" varchar(50) NOT NULL,
	"description" text,
	"address" text NOT NULL,
	"location" geography(Point, 4326),
	"verification_status" "verification_status" DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "donors_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "ngos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organization_name" varchar(255) NOT NULL,
	"registration_number" varchar(100) NOT NULL,
	"description" text,
	"address" text NOT NULL,
	"location" geography(Point, 4326),
	"service_radius_km" double precision DEFAULT 10 NOT NULL,
	"food_requirements" jsonb DEFAULT '[]',
	"verification_status" "verification_status" DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ngos_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "volunteers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"vehicle_type" "vehicle_type" DEFAULT 'BICYCLE' NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	"current_location" geography(Point, 4326),
	"thermal_transport_capable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volunteers_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "food_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"donor_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text NOT NULL,
	"food_category" "food_category" NOT NULL,
	"food_type" varchar(100),
	"quantity" double precision NOT NULL,
	"quantity_unit" varchar(30) NOT NULL,
	"preparation_time" timestamp with time zone,
	"available_from" timestamp with time zone DEFAULT now() NOT NULL,
	"expiry_at" timestamp with time zone NOT NULL,
	"pickup_address" text NOT NULL,
	"location" geography(Point, 4326),
	"storage_instructions" text,
	"allergens" jsonb DEFAULT '[]' NOT NULL,
	"status" "food_listing_status" DEFAULT 'AVAILABLE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "food_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"image_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"ngo_id" uuid NOT NULL,
	"reserved_quantity" double precision NOT NULL,
	"status" "reservation_status" DEFAULT 'PENDING' NOT NULL,
	"reserved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pickups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reservation_id" uuid NOT NULL,
	"volunteer_id" uuid,
	"pickup_otp_hash" varchar(255),
	"delivery_otp_hash" varchar(255),
	"pickup_verified_at" timestamp with time zone,
	"delivery_verified_at" timestamp with time zone,
	"pickup_status" "pickup_status" DEFAULT 'SCHEDULED' NOT NULL,
	"assigned_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pickup_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pickup_id" uuid NOT NULL,
	"event_type" varchar(50) NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"temperature_celsius" double precision,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"message" text NOT NULL,
	"notification_type" varchar(50) NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "impact_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"reservation_id" uuid NOT NULL,
	"meals_saved" integer NOT NULL,
	"food_weight_kg" double precision NOT NULL,
	"estimated_co2_avoided_kg" double precision NOT NULL,
	"calculation_method" varchar(100) DEFAULT 'IPCC_FOOD_WASTE_V2' NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(100) NOT NULL,
	"entity_id" uuid,
	"metadata" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_donor_id_donors_id_fk" FOREIGN KEY ("donor_id") REFERENCES "public"."donors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_images" ADD CONSTRAINT "food_images_listing_id_food_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."food_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_listing_id_food_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."food_listings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_ngo_id_ngos_id_fk" FOREIGN KEY ("ngo_id") REFERENCES "public"."ngos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_volunteer_id_volunteers_id_fk" FOREIGN KEY ("volunteer_id") REFERENCES "public"."volunteers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickup_events" ADD CONSTRAINT "pickup_events_pickup_id_pickups_id_fk" FOREIGN KEY ("pickup_id") REFERENCES "public"."pickups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_listing_id_food_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."food_listings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "donors_location_idx" ON "donors" USING gist ("location");--> statement-breakpoint
CREATE INDEX "donors_user_id_idx" ON "donors" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ngos_location_idx" ON "ngos" USING gist ("location");--> statement-breakpoint
CREATE INDEX "ngos_user_id_idx" ON "ngos" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "volunteers_location_idx" ON "volunteers" USING gist ("current_location");--> statement-breakpoint
CREATE INDEX "volunteers_user_id_idx" ON "volunteers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "food_listings_location_idx" ON "food_listings" USING gist ("location");--> statement-breakpoint
CREATE INDEX "food_listings_donor_id_idx" ON "food_listings" USING btree ("donor_id");--> statement-breakpoint
CREATE INDEX "food_listings_status_idx" ON "food_listings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "food_listings_expiry_idx" ON "food_listings" USING btree ("expiry_at");--> statement-breakpoint
CREATE INDEX "food_images_listing_id_idx" ON "food_images" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "reservations_listing_id_idx" ON "reservations" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "reservations_ngo_id_idx" ON "reservations" USING btree ("ngo_id");--> statement-breakpoint
CREATE INDEX "reservations_status_idx" ON "reservations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "pickups_reservation_id_idx" ON "pickups" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "pickups_volunteer_id_idx" ON "pickups" USING btree ("volunteer_id");--> statement-breakpoint
CREATE INDEX "pickups_status_idx" ON "pickups" USING btree ("pickup_status");--> statement-breakpoint
CREATE INDEX "pickup_events_pickup_id_idx" ON "pickup_events" USING btree ("pickup_id");--> statement-breakpoint
CREATE INDEX "pickup_events_created_at_idx" ON "pickup_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_id_idx" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_is_read_idx" ON "notifications" USING btree ("is_read");--> statement-breakpoint
CREATE INDEX "impact_records_listing_id_idx" ON "impact_records" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "impact_records_reservation_id_idx" ON "impact_records" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "impact_records_recorded_at_idx" ON "impact_records" USING btree ("recorded_at");--> statement-breakpoint
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");