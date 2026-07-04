import { PrismaClient, type FormFieldKey } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Kept in sync with src/server/form-fields/defaults.ts (inlined so this script
// stays standalone for `tsx`).
const DEFAULT_FIELD_CONFIG: Record<
  FormFieldKey,
  { isVisible: boolean; isRequired: boolean }
> = {
  fullName: { isVisible: true, isRequired: true },
  phone: { isVisible: true, isRequired: true },
  email: { isVisible: true, isRequired: false },
  department: { isVisible: false, isRequired: false },
  level: { isVisible: false, isRequired: false },
  matricNumber: { isVisible: false, isRequired: false },
};

async function main() {
  // 1) Admin user (from env, with dev fallbacks).
  const email = (
    process.env.ADMIN_EMAIL ?? "Greatpsychologists@gmail.com"
  ).toLowerCase();
  const name = process.env.ADMIN_NAME ?? "Faculty Admin";
  const password =
    process.env.ADMIN_PASSWORD ?? "Godisthegreatestpsychologist123";
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.adminUser.upsert({
    where: { email },
    update: { name },
    create: { email, name, passwordHash },
  });
  console.log(`✓ Admin user ready: ${admin.email}`);

  // 2) Default event marked as the public-active event + form field config.
  // The DB can hold many events, but the public site shows exactly one. On a
  // fresh install we create one and make it public-active. If events already
  // exist but none is active (e.g. right after the isPublicActive migration on
  // an empty flag), promote the oldest so the public site keeps resolving.
  let event = await prisma.event.findFirst({ where: { isPublicActive: true } });
  if (!event) {
    const oldest = await prisma.event.findFirst({ orderBy: { createdAt: "asc" } });
    if (oldest) {
      event = await prisma.event.update({
        where: { id: oldest.id },
        data: { isPublicActive: true },
      });
      console.log(`✓ Marked existing event public-active: ${event.title}`);
    } else {
      event = await prisma.event.create({
        data: {
          title: "Psychology Excellence Awards",
          subtitle: "Celebrating excellence in the Faculty of Psychology",
          votePrice: 100,
          status: "DRAFT",
          isPublicActive: true,
          showLeaderboardDuringVoting: false,
          showResultsAfterClose: true,
        },
      });
      console.log(`✓ Created public-active event: ${event.title}`);
    }
  } else {
    console.log(`✓ Public-active event already exists: ${event.title}`);
  }

  // Ensure a row exists for every configurable field key.
  for (const [fieldKey, cfg] of Object.entries(DEFAULT_FIELD_CONFIG) as [
    FormFieldKey,
    { isVisible: boolean; isRequired: boolean },
  ][]) {
    await prisma.formFieldConfig.upsert({
      where: { eventId_fieldKey: { eventId: event.id, fieldKey } },
      update: {},
      create: { eventId: event.id, fieldKey, ...cfg },
    });
  }
  console.log("✓ Form field config ready");

  console.log("\nSeed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
