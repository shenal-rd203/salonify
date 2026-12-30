import {
  PrismaClient,
  AppointmentStatus,
  AppointmentSource,
  AdminRole,
} from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database with Sri Lankan pilot salon data...");

  const shopSlug = "demo-salon";

  // Clean up previous demo shop data if it exists (cascades to related tables)
  const existingShop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
  });

  if (existingShop) {
    console.log("Cleaning up previous demo shop data...");
    await prisma.shop.delete({
      where: { id: existingShop.id },
    });
  }

  // 1. Create Pilot Shop
  const shop = await prisma.shop.create({
    data: {
      slug: shopSlug,
      name: "Studio Colombo Hair & Grooming",
      tagline: "Hair & Grooming Studio",
      about:
        "Studio Colombo is a boutique hair and grooming studio on Flower Road, Colombo 07. Blending classic barbering craft with modern ladies styling, we offer unhurried appointments, tailored consultations, and instant WhatsApp booking.",
      phoneNumber: "+94771234567",
      address: "42 Flower Road, Colombo 07, Sri Lanka",
      mapsUrl: "https://maps.google.com/?q=6.9126,79.8562",
      galleryUrls: [
        "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1200&q=80",
      ],
      timeZone: "Asia/Colombo",
      whatsappApiId: "wa_demo_colombo",
    },
  });
  console.log(`Created Shop: ${shop.name} (${shop.slug})`);

  // 2. Create Shop Settings (Split operating hours with 10 min buffer, 60 min cancel cutoff)
  const shopSettings = await prisma.shopSettings.create({
    data: {
      shopId: shop.id,
      minNoticeHours: 1,
      maxAdvanceDays: 14,
      bufferMins: 10,
      cancelCutoffMins: 60,
      isBookingOpen: true,
      operatingHours: {
        monday: [
          { open: "09:00", close: "13:00" },
          { open: "14:00", close: "19:30" },
        ],
        tuesday: [
          { open: "09:00", close: "13:00" },
          { open: "14:00", close: "19:30" },
        ],
        wednesday: [
          { open: "09:00", close: "13:00" },
          { open: "14:00", close: "19:30" },
        ],
        thursday: [
          { open: "09:00", close: "13:00" },
          { open: "14:00", close: "19:30" },
        ],
        friday: [
          { open: "09:00", close: "13:00" },
          { open: "14:00", close: "19:30" },
        ],
        saturday: [
          { open: "09:00", close: "13:00" },
          { open: "14:00", close: "18:30" },
        ],
        sunday: null,
      },
    },
  });
  console.log(
    `Created Shop Settings (buffer: ${shopSettings.bufferMins}m, notice: ${shopSettings.minNoticeHours}h, cutoff: ${shopSettings.cancelCutoffMins}m)`,
  );

  // 3. Create 2 Staff (Husband & Wife Boutique Team)
  const kasun = await prisma.staff.create({
    data: {
      shopId: shop.id,
      name: "Kasun Perera",
      title: "Master Barber & Co-Founder",
      avatarUrl:
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80",
      displayOrder: 1,
      isActive: true,
    },
  });

  const nadeesha = await prisma.staff.create({
    data: {
      shopId: shop.id,
      name: "Nadeesha Perera",
      title: "Creative Stylist & Colorist",
      avatarUrl:
        "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80",
      displayOrder: 2,
      isActive: true,
    },
  });
  console.log(`Created Staff: ${kasun.name} & ${nadeesha.name}`);

  // 4. Create Services (LKR pricing)
  const gentsHaircut = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Gents Classic Haircut",
      description:
        "Tailored scissor or clipper cut finished with a crisp neckline and styling.",
      imageUrl:
        "https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=400&q=80",
      category: "GENTS",
      durationMins: 30,
      price: 1500.0,
      isActive: true,
    },
  });

  const beardTrim = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Beard Trim & Hot Towel",
      description:
        "Precision beard shaping with soothing hot towel prep and beard oil finish.",
      imageUrl:
        "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=400&q=80",
      category: "GENTS",
      durationMins: 20,
      price: 1000.0,
      isActive: true,
    },
  });

  const ladiesWashBlowdry = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Ladies Wash & Blowdry",
      description:
        "Relaxing wash, conditioning massage, and salon-smooth round-brush blowout.",
      imageUrl:
        "https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 45,
      price: 3000.0,
      isActive: true,
    },
  });

  const hairColoring = await prisma.service.create({
    data: {
      shopId: shop.id,
      name: "Full Hair Coloring & Styling",
      description:
        "Consultation-led single-process color with glossy seal treatment and finish.",
      imageUrl:
        "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=400&q=80",
      category: "LADIES_UNISEX",
      durationMins: 90,
      price: 8500.0,
      isActive: true,
    },
  });
  console.log("Created 4 Services: 2 Gents & 2 Ladies/Unisex (LKR)");

  // 5. Link Staff to Services (Gents -> Kasun, Ladies/Unisex -> Nadeesha)
  await prisma.staffService.createMany({
    data: [
      { staffId: kasun.id, serviceId: gentsHaircut.id },
      { staffId: kasun.id, serviceId: beardTrim.id },
      { staffId: nadeesha.id, serviceId: ladiesWashBlowdry.id },
      { staffId: nadeesha.id, serviceId: hairColoring.id },
    ],
  });
  console.log("Mapped StaffService relations");

  // 6. Create Shop-Scoped Customers
  const customerKavinda = await prisma.customer.upsert({
    where: {
      shopId_phoneNumber: {
        shopId: shop.id,
        phoneNumber: "+94772345678",
      },
    },
    update: { name: "Kavinda Silva" },
    create: {
      shopId: shop.id,
      phoneNumber: "+94772345678",
      name: "Kavinda Silva",
      noShowStrikes: 0,
    },
  });

  const customerDilini = await prisma.customer.upsert({
    where: {
      shopId_phoneNumber: {
        shopId: shop.id,
        phoneNumber: "+94719876543",
      },
    },
    update: { name: "Dilini Fernando" },
    create: {
      shopId: shop.id,
      phoneNumber: "+94719876543",
      name: "Dilini Fernando",
      noShowStrikes: 0,
    },
  });
  console.log(
    `Created Customers: ${customerKavinda.name}, ${customerDilini.name}`,
  );

  // 7. Create Daily Schedules for today (UTC date)
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  await prisma.dailyStaffSchedule.createMany({
    data: [
      { staffId: kasun.id, date: today, isWorking: true },
      { staffId: nadeesha.id, date: today, isWorking: true },
    ],
    skipDuplicates: true,
  });

  // 8. Create 2 sample Appointments today (10:00 and 11:00 SLST = 04:30 and 05:30 UTC)
  const todayDateStr = today.toISOString().split("T")[0];

  const appointment1 = await prisma.appointment.create({
    data: {
      shopId: shop.id,
      staffId: kasun.id,
      customerId: customerKavinda.id,
      clientName: customerKavinda.name,
      startTime: new Date(`${todayDateStr}T04:30:00.000Z`),
      endTime: new Date(`${todayDateStr}T05:00:00.000Z`),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.WEB,
      totalPrice: gentsHaircut.price,
      services: {
        create: [
          {
            serviceId: gentsHaircut.id,
            priceAtBooking: gentsHaircut.price,
            durationAtBooking: gentsHaircut.durationMins,
          },
        ],
      },
    },
  });

  const appointment2 = await prisma.appointment.create({
    data: {
      shopId: shop.id,
      staffId: nadeesha.id,
      customerId: customerDilini.id,
      clientName: customerDilini.name,
      startTime: new Date(`${todayDateStr}T05:30:00.000Z`),
      endTime: new Date(`${todayDateStr}T06:15:00.000Z`),
      status: AppointmentStatus.BOOKED,
      source: AppointmentSource.WEB,
      totalPrice: ladiesWashBlowdry.price,
      services: {
        create: [
          {
            serviceId: ladiesWashBlowdry.id,
            priceAtBooking: ladiesWashBlowdry.price,
            durationAtBooking: ladiesWashBlowdry.durationMins,
          },
        ],
      },
    },
  });

  console.log("Created 2 sample Appointments for today (SLST):");
  console.log(
    `   - ${appointment1.id}: Kasun Perera @ 10:00-10:30 (${customerKavinda.name})`,
  );
  console.log(
    `   - ${appointment2.id}: Nadeesha Perera @ 11:00-11:45 (${customerDilini.name})`,
  );

  // 9. Seed Admin Users (Owner for demo-salon + Super Admin)
  const owner = await prisma.adminUser.upsert({
    where: { email: "owner@demo-salon.lk" },
    update: {
      shopId: shop.id,
      name: "Kasun Perera",
      role: AdminRole.OWNER,
      isActive: true,
      passwordHash: hashPassword("Salonify123!"),
    },
    create: {
      shopId: shop.id,
      email: "owner@demo-salon.lk",
      name: "Kasun Perera",
      role: AdminRole.OWNER,
      isActive: true,
      passwordHash: hashPassword("Salonify123!"),
    },
  });

  const superAdmin = await prisma.adminUser.upsert({
    where: { email: "admin@salonify.lk" },
    update: {
      shopId: null,
      name: "Salonify Admin",
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
      passwordHash: hashPassword("SalonifyAdmin123!"),
    },
    create: {
      shopId: null,
      email: "admin@salonify.lk",
      name: "Salonify Admin",
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
      passwordHash: hashPassword("SalonifyAdmin123!"),
    },
  });

  console.log(`Seeded Admin Users: ${owner.email} (OWNER), ${superAdmin.email} (SUPER_ADMIN)`);
  console.log("Database seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("Error during seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
