-- Additive: carry HMS hospital scope and doctor-profile binding on staff invites.
ALTER TABLE "Invite" ADD COLUMN "hospitalId" TEXT;
ALTER TABLE "Invite" ADD COLUMN "doctorProfileId" TEXT;
