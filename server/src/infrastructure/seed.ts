import type { Db } from "mongodb";
import bcrypt from "bcryptjs";
import type { EventConfigDocument } from "../domain/types.js";

const DEFAULT_CONFIG: EventConfigDocument = {
  _id: "event-config",
  eventName: "Evento Principal",
  eventDate: new Date("2026-12-31T20:00:00.000Z"),
  capacity: 100,
  basePriceCents: 5000,
  incrementCents: 250,
  soldCount: 0,
};

export async function seedDatabase(db: Db): Promise<void> {
  const config = db.collection<EventConfigDocument>("config");
  const users = db.collection("users");

  const existingConfig = await config.findOne({ _id: "event-config" });
  if (!existingConfig) {
    await config.insertOne(DEFAULT_CONFIG);
  }

  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@tickets.test";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "admin123";
  const existingAdmin = await users.findOne({ email: adminEmail });

  if (!existingAdmin) {
    await users.insertOne({
      dni: "00000000",
      email: adminEmail,
      firstName: "Admin",
      lastName: "Sistema",
      passwordHash: await bcrypt.hash(adminPassword, 10),
      role: "admin",
      createdAt: new Date(),
    });
    console.log(`Admin creado: ${adminEmail}`);
  }

  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex({ dni: 1 });
  await users.createIndex({ firstName: 1 });
  await users.createIndex({ lastName: 1 });
  await db.collection("tickets").createIndex({ buyerId: 1, purchasedAt: -1 });
  await db.collection("tickets").createIndex({ purchasedAt: -1 });
}
