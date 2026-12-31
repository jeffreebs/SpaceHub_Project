-- CreateEnum
CREATE TYPE "Role" AS ENUM ('MEMBER', 'ADMIN');

-- CreateEnum
CREATE TYPE "SpaceType" AS ENUM ('INDIVIDUAL_DESK', 'PRIVATE_ROOM', 'ENTERPRISE_SUITE');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MembershipPlan" AS ENUM ('BASIC', 'PRO', 'ENTERPRISE');

-- DropForeignKey
ALTER TABLE "Membership" DROP CONSTRAINT "Membership_userId_fkey";

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role" USING UPPER(TRIM("role"))::"Role";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

-- AlterTable
ALTER TABLE "Membership" ALTER COLUMN "plan" DROP DEFAULT;
ALTER TABLE "Membership" ALTER COLUMN "plan" TYPE "MembershipPlan" USING UPPER(TRIM("plan"))::"MembershipPlan";
ALTER TABLE "Membership" ALTER COLUMN "plan" SET DEFAULT 'BASIC';

-- AlterTable
ALTER TABLE "Booking" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Booking" ALTER COLUMN "status" TYPE "BookingStatus"
  USING REPLACE(UPPER(TRIM("status")), 'CANCELED', 'CANCELLED')::"BookingStatus";
ALTER TABLE "Booking" ALTER COLUMN "status" SET DEFAULT 'CONFIRMED';
ALTER TABLE "Booking" ALTER COLUMN "totalPrice" TYPE DECIMAL(10,2) USING ROUND("totalPrice"::numeric, 2);

-- AlterTable
ALTER TABLE "Space" ALTER COLUMN "type" TYPE "SpaceType" USING TRANSLATE(UPPER(TRIM("type")), ' -', '__')::"SpaceType";
ALTER TABLE "Space" ALTER COLUMN "pricePerHour" SET DATA TYPE DECIMAL(10,2);
ALTER TABLE "Space" ADD COLUMN "location" TEXT;
UPDATE "Space" SET "location" = 'Sin asignar' WHERE "location" IS NULL;
ALTER TABLE "Space" ALTER COLUMN "location" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Booking_spaceId_startTime_endTime_idx" ON "Booking"("spaceId", "startTime", "endTime");

-- CreateIndex
CREATE INDEX "Booking_userId_idx" ON "Booking"("userId");

-- CreateIndex
CREATE INDEX "Membership_endDate_idx" ON "Membership"("endDate");

-- CreateIndex
CREATE INDEX "Space_isActive_type_idx" ON "Space"("isActive", "type");

-- CreateIndex
CREATE INDEX "Space_location_idx" ON "Space"("location");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Regla de negocio en la base: dos reservas activas no pueden solaparse en el mismo espacio
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking" ADD CONSTRAINT "booking_no_overlap"
  EXCLUDE USING gist ("spaceId" WITH =, tsrange("startTime", "endTime") WITH &&)
  WHERE ("status" <> 'CANCELLED');