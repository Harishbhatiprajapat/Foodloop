ALTER TABLE "volunteers" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "volunteers" ADD COLUMN "service_area" varchar(200);--> statement-breakpoint
ALTER TABLE "volunteers" ADD COLUMN "service_radius_km" double precision DEFAULT 10 NOT NULL;