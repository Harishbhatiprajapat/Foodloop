CREATE TYPE "public"."storage_requirement" AS ENUM('HOT_HOLDING', 'REFRIGERATED', 'FROZEN', 'ROOM_TEMPERATURE');--> statement-breakpoint
CREATE TABLE "ratings_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reservation_id" uuid NOT NULL,
	"reviewer_user_id" uuid NOT NULL,
	"target_donor_id" uuid,
	"target_ngo_id" uuid,
	"target_volunteer_id" uuid,
	"rating" integer NOT NULL,
	"food_freshness_rating" integer,
	"timeliness_rating" integer,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ratings_reviews_rating_check" CHECK ("ratings_reviews"."rating" >= 1 AND "ratings_reviews"."rating" <= 5),
	CONSTRAINT "ratings_reviews_freshness_check" CHECK ("ratings_reviews"."food_freshness_rating" IS NULL OR ("ratings_reviews"."food_freshness_rating" >= 1 AND "ratings_reviews"."food_freshness_rating" <= 5)),
	CONSTRAINT "ratings_reviews_timeliness_check" CHECK ("ratings_reviews"."timeliness_rating" IS NULL OR ("ratings_reviews"."timeliness_rating" >= 1 AND "ratings_reviews"."timeliness_rating" <= 5))
);
--> statement-breakpoint
ALTER TABLE "ngos" ALTER COLUMN "food_requirements" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_url" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "donors" ADD COLUMN "fssai_license_number" varchar(100);--> statement-breakpoint
ALTER TABLE "donors" ADD COLUMN "average_rating" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "donors" ADD COLUMN "total_rescues" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "donors" ADD COLUMN "verification_document_urls" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "ngos" ADD COLUMN "darpan_id" varchar(100);--> statement-breakpoint
ALTER TABLE "ngos" ADD COLUMN "ngo_capacity_meals_per_day" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "ngos" ADD COLUMN "average_rating" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ngos" ADD COLUMN "total_rescues" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ngos" ADD COLUMN "verification_document_urls" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "volunteers" ADD COLUMN "is_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "volunteers" ADD COLUMN "last_location_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "volunteers" ADD COLUMN "average_rating" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "volunteers" ADD COLUMN "total_rescues" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "food_listings" ADD COLUMN "remaining_quantity" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "food_listings" ADD COLUMN "dietary_tags" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "food_listings" ADD COLUMN "storage_requirement" "storage_requirement" DEFAULT 'ROOM_TEMPERATURE' NOT NULL;--> statement-breakpoint
ALTER TABLE "food_listings" ADD COLUMN "initial_temperature_celsius" double precision;--> statement-breakpoint
ALTER TABLE "food_listings" ADD COLUMN "pickup_window_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "food_listings" ADD COLUMN "is_urgent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "food_images" ADD COLUMN "cloudinary_public_id" varchar(255);--> statement-breakpoint
ALTER TABLE "food_images" ADD COLUMN "is_primary" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "route_polyline" text;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "estimated_distance_km" double precision;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "estimated_duration_min" integer;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "eta_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "current_lat" double precision;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "current_lng" double precision;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "rejection_reason" text;--> statement-breakpoint
ALTER TABLE "pickups" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "action_url" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "metadata" jsonb DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "impact_records" ADD COLUMN "water_saved_liters" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "ip_address" varchar(64);--> statement-breakpoint
ALTER TABLE "ratings_reviews" ADD CONSTRAINT "ratings_reviews_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings_reviews" ADD CONSTRAINT "ratings_reviews_reviewer_user_id_users_id_fk" FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings_reviews" ADD CONSTRAINT "ratings_reviews_target_donor_id_donors_id_fk" FOREIGN KEY ("target_donor_id") REFERENCES "public"."donors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings_reviews" ADD CONSTRAINT "ratings_reviews_target_ngo_id_ngos_id_fk" FOREIGN KEY ("target_ngo_id") REFERENCES "public"."ngos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings_reviews" ADD CONSTRAINT "ratings_reviews_target_volunteer_id_volunteers_id_fk" FOREIGN KEY ("target_volunteer_id") REFERENCES "public"."volunteers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ratings_reviews_reservation_reviewer_unique" ON "ratings_reviews" USING btree ("reservation_id","reviewer_user_id");--> statement-breakpoint
CREATE INDEX "ratings_reviews_target_donor_id_idx" ON "ratings_reviews" USING btree ("target_donor_id");--> statement-breakpoint
CREATE INDEX "ratings_reviews_target_ngo_id_idx" ON "ratings_reviews" USING btree ("target_ngo_id");--> statement-breakpoint
CREATE INDEX "ratings_reviews_target_volunteer_id_idx" ON "ratings_reviews" USING btree ("target_volunteer_id");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "users_is_active_idx" ON "users" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "donors_verification_status_idx" ON "donors" USING btree ("verification_status");--> statement-breakpoint
CREATE INDEX "ngos_verification_status_idx" ON "ngos" USING btree ("verification_status");--> statement-breakpoint
CREATE INDEX "volunteers_is_available_idx" ON "volunteers" USING btree ("is_available");--> statement-breakpoint
CREATE INDEX "food_listings_is_urgent_idx" ON "food_listings" USING btree ("is_urgent");--> statement-breakpoint
CREATE INDEX "food_listings_status_expiry_idx" ON "food_listings" USING btree ("status","expiry_at");--> statement-breakpoint
CREATE INDEX "reservations_listing_status_idx" ON "reservations" USING btree ("listing_id","status");--> statement-breakpoint
CREATE INDEX "notifications_user_read_idx" ON "notifications" USING btree ("user_id","is_read");--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_registration_number_unique" UNIQUE("registration_number");--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_reservation_id_unique" UNIQUE("reservation_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_non_empty_check" CHECK (length(trim("users"."email")) > 3);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_average_rating_check" CHECK ("donors"."average_rating" >= 0 AND "donors"."average_rating" <= 5);--> statement-breakpoint
ALTER TABLE "donors" ADD CONSTRAINT "donors_total_rescues_check" CHECK ("donors"."total_rescues" >= 0);--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_service_radius_check" CHECK ("ngos"."service_radius_km" > 0 AND "ngos"."service_radius_km" <= 200);--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_capacity_meals_check" CHECK ("ngos"."ngo_capacity_meals_per_day" > 0);--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_average_rating_check" CHECK ("ngos"."average_rating" >= 0 AND "ngos"."average_rating" <= 5);--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_total_rescues_check" CHECK ("ngos"."total_rescues" >= 0);--> statement-breakpoint
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_average_rating_check" CHECK ("volunteers"."average_rating" >= 0 AND "volunteers"."average_rating" <= 5);--> statement-breakpoint
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_total_rescues_check" CHECK ("volunteers"."total_rescues" >= 0);--> statement-breakpoint
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_quantity_positive_check" CHECK ("food_listings"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_remaining_range_check" CHECK ("food_listings"."remaining_quantity" >= 0 AND "food_listings"."remaining_quantity" <= "food_listings"."quantity");--> statement-breakpoint
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_expiry_after_available_check" CHECK ("food_listings"."expiry_at" > "food_listings"."available_from");--> statement-breakpoint
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_temp_range_check" CHECK ("food_listings"."initial_temperature_celsius" IS NULL OR ("food_listings"."initial_temperature_celsius" >= -40 AND "food_listings"."initial_temperature_celsius" <= 120));--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_quantity_positive_check" CHECK ("reservations"."reserved_quantity" > 0);--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_distance_non_negative_check" CHECK ("pickups"."estimated_distance_km" IS NULL OR "pickups"."estimated_distance_km" >= 0);--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_duration_non_negative_check" CHECK ("pickups"."estimated_duration_min" IS NULL OR "pickups"."estimated_duration_min" >= 0);--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_current_lat_range_check" CHECK ("pickups"."current_lat" IS NULL OR ("pickups"."current_lat" >= -90 AND "pickups"."current_lat" <= 90));--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_current_lng_range_check" CHECK ("pickups"."current_lng" IS NULL OR ("pickups"."current_lng" >= -180 AND "pickups"."current_lng" <= 180));--> statement-breakpoint
ALTER TABLE "pickup_events" ADD CONSTRAINT "pickup_events_lat_range_check" CHECK ("pickup_events"."latitude" IS NULL OR ("pickup_events"."latitude" >= -90 AND "pickup_events"."latitude" <= 90));--> statement-breakpoint
ALTER TABLE "pickup_events" ADD CONSTRAINT "pickup_events_lng_range_check" CHECK ("pickup_events"."longitude" IS NULL OR ("pickup_events"."longitude" >= -180 AND "pickup_events"."longitude" <= 180));--> statement-breakpoint
ALTER TABLE "pickup_events" ADD CONSTRAINT "pickup_events_temp_range_check" CHECK ("pickup_events"."temperature_celsius" IS NULL OR ("pickup_events"."temperature_celsius" >= -40 AND "pickup_events"."temperature_celsius" <= 120));--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_meals_non_negative_check" CHECK ("impact_records"."meals_saved" >= 0);--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_weight_non_negative_check" CHECK ("impact_records"."food_weight_kg" >= 0);--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_co2_non_negative_check" CHECK ("impact_records"."estimated_co2_avoided_kg" >= 0);--> statement-breakpoint
ALTER TABLE "impact_records" ADD CONSTRAINT "impact_records_water_non_negative_check" CHECK ("impact_records"."water_saved_liters" >= 0);