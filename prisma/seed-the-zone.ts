import {
  PrismaClient,
  AppointmentStatus,
  AppointmentSource,
  AdminRole,
} from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

function getNextOpenDateUtc(): Date {
  const now = new Date();
  // Shift to Asia/Colombo (+05:30) to determine the local calendar day
  const colomboMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const colomboDate = new Date(colomboMs);
  const year = colomboDate.getUTCFullYear();
  const month = colomboDate.getUTCMonth();
  const day = colomboDate.getUTCDate();

  const target = new Date(Date.UTC(year, month, day));
  // THE ZONE is closed on Tuesdays (day 2)
  if (target.getUTCDay() === 2) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target;
}

async function main() {
  console.log("Seeding database for THE ZONE - Exclusive Hair and Beauty Destination...");

  const shopSlug = "the-zone";

  // Clean up previous seed data for this slug if it exists (cascades to related tables)
  const existingShop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
  });

  if (existingShop) {
    console.log(`Cleaning up previous '${shopSlug}' data...`);
    await prisma.shop.delete({
      where: { id: existingShop.id },
    });
  }

  // 1. Create Shop
  const shop = await prisma.shop.create({
    data: {
      slug: shopSlug,
      name: "THE ZONE - Exclusive Hair and Beauty Destination",
      tagline: "Exclusive Hair & Beauty Destination",
      about:
        "Located along Kandy Road in Kadawatha, THE ZONE is an exclusive hair and beauty destination offering precision cuts, signature color, keratin care, and rejuvenating beauty treatments in a calm, modern studio.",
      phoneNumber: "+94717333030",
      address: "179/1b Kandy Rd, Kadawatha 11850",
      mapsUrl:
        "https://www.google.com/maps/search/?api=1&query=XWRR%2BVR%20Kadawatha",
      galleryUrls: [
        "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1200&q=80",
      ],
      timeZone: "Asia/Colombo",
      whatsappApiId: "wa_the_zone_kadawatha",
    },
  });
  console.log(`Created Shop: ${shop.name} (${shop.slug})`);

  // 2. Create Shop Settings (Open Wed–Mon 9:00 AM–8:00 PM, Closed Tuesday)
  const dailyHours = [{ open: "09:00", close: "20:00" }];
  const shopSettings = await prisma.shopSettings.create({
    data: {
      shopId: shop.id,
      minNoticeHours: 1,
      maxAdvanceDays: 14,
      bufferMins: 10,
      cancelCutoffMins: 60,
      isBookingOpen: true,
      operatingHours: {
        monday: dailyHours,
        tuesday: null,
        wednesday: dailyHours,
        thursday: dailyHours,
        friday: dailyHours,
        saturday: dailyHours,
        sunday: dailyHours,
      },
    },
  });
  console.log(
    `Created Shop Settings (buffer: ${shopSettings.bufferMins}m, notice: ${shopSettings.minNoticeHours}h, cutoff: ${shopSettings.cancelCutoffMins}m)`,
  );

  // 3. Create Staff Team
  const tharindu = await prisma.staff.create({
    data: {
      shopId: shop.id,
      name: "Tharindu Jayasinghe",
      title: "Senior Hair Stylist & Barber",
      avatarUrl:
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80",
      displayOrder: 1,
      isActive: true,
    },
  });

  const sachini = await prisma.staff.create({
    data: {
      shopId: shop.id,
      name: "Sachini Perera",
      title: "Lead Hair Colorist & Stylist",
      avatarUrl:
        "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80",
      displayOrder: 2,
      isActive: true,
    },
  });

  const amaya = await prisma.staff.create({
    data: {
      shopId: shop.id,
      name: "Amaya Wijesinghe",
      title: "Senior Beauty Therapist",
      avatarUrl:
        "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80",
      displayOrder: 3,
      isActive: true,
    },
  });
  console.log(`Created Staff: ${tharindu.name}, ${sachini.name}, ${amaya.name}`);

  // 4. Create Services (LKR pricing)
  const gentsHaircut = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Classic Haircut & Styling",
      description:
        "Precision scissor or clipper cut tailored to your face shape, finished with styling.",
      imageUrl:
        "https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=400&q=80",
      category: "GENTS",
      durationMins: 30,
      price: 1500.0,
      isActive: true,
    },
  });

  const skinFade = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Signature Skin Fade",
      description:
        "Clean blended fade with crisp lineup and matte or glossy finish.",
      imageUrl:
        "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=400&q=80",
      category: "GENTS",
      durationMins: 40,
      price: 2000.0,
      isActive: true,
    },
  });

  const beardTrim = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Beard Trim & Hot Towel",
      description:
        "Sharp beard sculpting with relaxing hot towel prep and nourishing oil.",
      imageUrl:
        "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=400&q=80",
      category: "GENTS",
      durationMins: 25,
      price: 1200.0,
      isActive: true,
    },
  });

  const ladiesCutBlowdry = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Ladies Haircut & Blowdry",
      description:
        "Consultation-led cut, relaxing wash, and smooth round-brush blowout.",
      imageUrl:
        "https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 60,
      price: 3500.0,
      isActive: true,
    },
  });

  const washBlowdry = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Wash & Blowdry",
      description:
        "Deep cleansing wash, conditioning scalp massage, and sleek salon finish.",
      imageUrl:
        "https://images.unsplash.com/photo-1560869713-7d0a29430803?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 45,
      price: 2800.0,
      isActive: true,
    },
  });

  const fullColor = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Full Hair Coloring & Gloss",
      description:
        "Rich, lasting single-process color sealed with a luminous shine treatment.",
      imageUrl:
        "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 120,
      price: 12500.0,
      isActive: true,
    },
  });

  const keratinTreatment = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Keratin Smoothing Treatment",
      description:
        "Frizz-control keratin infusion for silky, manageable hair lasting months.",
      imageUrl:
        "https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 150,
      price: 18000.0,
      isActive: true,
    },
  });

  const glowFacial = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Express Glow Facial",
      description:
        "Revitalizing cleanse, gentle exfoliation, hydrating mask, and facial massage.",
      imageUrl:
        "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 45,
      price: 4500.0,
      isActive: true,
    },
  });

  const maniPedi = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Classic Manicure & Pedicure",
      description:
        "Nail shaping, cuticle care, exfoliation, massage, and polish of your choice.",
      imageUrl:
        "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 60,
      price: 3800.0,
      isActive: true,
    },
  });

  const threading = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Eyebrow Threading & Shaping",
      description: "Quick, clean brow shaping tailored to frame your features.",
      imageUrl:
        "https://images.unsplash.com/photo-1516975080664-ed2fc6a32937?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 15,
      price: 600.0,
      isActive: true,
    },
  });
  console.log("Created 10 Services: 3 Gents & 7 Ladies/Unisex (LKR)");

  // 5. Link Staff to Services
  await prisma.staffService.createMany({
    data: [
      { staffId: tharindu.id, serviceId: gentsHaircut.id },
      { staffId: tharindu.id, serviceId: skinFade.id },
      { staffId: tharindu.id, serviceId: beardTrim.id },
      { staffId: sachini.id, serviceId: ladiesCutBlowdry.id },
      { staffId: sachini.id, serviceId: washBlowdry.id },
      { staffId: sachini.id, serviceId: fullColor.id },
      { staffId: sachini.id, serviceId: keratinTreatment.id },
      { staffId: amaya.id, serviceId: glowFacial.id },
      { staffId: amaya.id, serviceId: maniPedi.id },
      { staffId: amaya.id, serviceId: threading.id },
    ],
  });
  console.log("Mapped StaffService relations");

  // 6. Create Shop-Scoped Demo Customers
  const customerShehan = await prisma.customer.create({
    data: {
      shopId: shop.id,
      phoneNumber: "+94771122334",
      name: "Shehan Fernando",
      noShowStrikes: 0,
    },
  });

  const customerNethmi = await prisma.customer.create({
    data: {
      shopId: shop.id,
      phoneNumber: "+94712233445",
      name: "Nethmi Rajapaksha",
      noShowStrikes: 0,
    },
  });

  const customerDinithi = await prisma.customer.create({
    data: {
      shopId: shop.id,
      phoneNumber: "+94763344556",
      name: "Dinithi Senanayake",
      noShowStrikes: 0,
    },
  });
  console.log(
    `Created Customers: ${customerShehan.name}, ${customerNethmi.name}, ${customerDinithi.name}`,
  );

  // 7. Create Daily Staff Schedules for the next open day
  const openDate = getNextOpenDateUtc();
  const dateStr = openDate.toISOString().split("T")[0];

  await prisma.dailyStaffSchedule.createMany({
    data: [
      { staffId: tharindu.id, date: openDate, isWorking: true },
      { staffId: sachini.id, date: openDate, isWorking: true },
      { staffId: amaya.id, date: openDate, isWorking: true },
    ],
    skipDuplicates: true,
  });

  // 8. Create 3 sample Appointments (10:00, 11:30, 14:00 SLST -> 04:30, 06:00, 08:30 UTC)
  const appt1 = await prisma.appointment.create({
    data: {
      shopId: shop.id,
      staffId: tharindu.id,
      customerId: customerShehan.id,
      clientName: customerShehan.name,
      startTime: new Date(`${dateStr}T04:30:00.000Z`),
      endTime: new Date(`${dateStr}T05:10:00.000Z`),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.WEB,
      totalPrice: skinFade.price,
      services: {
        create: [
          {
            serviceId: skinFade.id,
            priceAtBooking: skinFade.price,
            durationAtBooking: skinFade.durationMins,
          },
        ],
      },
    },
  });

  const appt2 = await prisma.appointment.create({
    data: {
      shopId: shop.id,
      staffId: sachini.id,
      customerId: customerNethmi.id,
      clientName: customerNethmi.name,
      startTime: new Date(`${dateStr}T06:00:00.000Z`),
      endTime: new Date(`${dateStr}T07:00:00.000Z`),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.WEB,
      totalPrice: ladiesCutBlowdry.price,
      services: {
        create: [
          {
            serviceId: ladiesCutBlowdry.id,
            priceAtBooking: ladiesCutBlowdry.price,
            durationAtBooking: ladiesCutBlowdry.durationMins,
          },
        ],
      },
    },
  });

  const appt3 = await prisma.appointment.create({
    data: {
      shopId: shop.id,
      staffId: amaya.id,
      customerId: customerDinithi.id,
      clientName: customerDinithi.name,
      startTime: new Date(`${dateStr}T08:30:00.000Z`),
      endTime: new Date(`${dateStr}T09:15:00.000Z`),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.PHONE,
      totalPrice: glowFacial.price,
      services: {
        create: [
          {
            serviceId: glowFacial.id,
            priceAtBooking: glowFacial.price,
            durationAtBooking: glowFacial.durationMins,
          },
        ],
      },
    },
  });

  console.log(`Created 3 sample Appointments for ${dateStr} (SLST):`);
  console.log(
    `   - ${appt1.id}: ${tharindu.name} @ 10:00-10:40 (${customerShehan.name})`,
  );
  console.log(
    `   - ${appt2.id}: ${sachini.name} @ 11:30-12:30 (${customerNethmi.name})`,
  );
  console.log(
    `   - ${appt3.id}: ${amaya.name} @ 14:00-14:45 (${customerDinithi.name})`,
  );

  // 9. Seed Owner Admin User for THE ZONE
  const owner = await prisma.adminUser.upsert({
    where: { email: "owner@the-zone.lk" },
    update: {
      shopId: shop.id,
      name: "THE ZONE Owner",
      role: AdminRole.OWNER,
      isActive: true,
      passwordHash: hashPassword("TheZone123!"),
    },
    create: {
      shopId: shop.id,
      email: "owner@the-zone.lk",
      name: "THE ZONE Owner",
      role: AdminRole.OWNER,
      isActive: true,
      passwordHash: hashPassword("TheZone123!"),
    },
  });

  console.log(`Seeded Admin User: ${owner.email} (OWNER)`);
  console.log("THE ZONE demo seed completed successfully!");
  console.log(`Public booking page: /${shop.slug}`);
}

main()
  .catch((e) => {
    console.error("Error during THE ZONE seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
