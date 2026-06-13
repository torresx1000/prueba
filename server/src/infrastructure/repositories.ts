import type { Db, ObjectId } from "mongodb";
import type { EventConfigDocument, PublicTicket, PublicUser, TicketDocument, UserDocument } from "../domain/types.js";
import { currentPriceCents, fromCents } from "../domain/money.js";

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user._id.toString(),
    dni: user.dni,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  };
}

export async function getConfig(db: Db): Promise<EventConfigDocument> {
  const config = await db.collection<EventConfigDocument>("config").findOne({ _id: "event-config" });
  if (!config) throw new Error("Configuracion no encontrada");
  return config;
}

export async function getPublicEvent(db: Db) {
  const config = await getConfig(db);
  return {
    eventName: config.eventName,
    eventDate: config.eventDate.toISOString(),
    capacity: config.capacity,
    soldCount: config.soldCount,
    availableTickets: Math.max(config.capacity - config.soldCount, 0),
    currentPrice: fromCents(currentPriceCents(config.basePriceCents, config.incrementCents, config.soldCount)),
    basePrice: fromCents(config.basePriceCents),
    increment: fromCents(config.incrementCents),
  };
}

export async function findUserByEmail(db: Db, email: string): Promise<UserDocument | null> {
  return db.collection<UserDocument>("users").findOne({ email: email.toLowerCase() });
}

export async function findUserById(db: Db, id: ObjectId): Promise<UserDocument | null> {
  return db.collection<UserDocument>("users").findOne({ _id: id });
}

export async function createUser(
  db: Db,
  data: { dni: string; email: string; firstName: string; lastName: string; passwordHash: string }
): Promise<UserDocument> {
  const users = db.collection<UserDocument>("users");
  const result = await users.insertOne({
    dni: data.dni,
    email: data.email.toLowerCase(),
    firstName: data.firstName,
    lastName: data.lastName,
    passwordHash: data.passwordHash,
    role: "user",
    createdAt: new Date(),
  } as unknown as UserDocument);
  const user = await users.findOne({ _id: result.insertedId });
  if (!user) throw new Error("No se pudo crear el usuario");
  return user;
}

export async function toPublicTicket(db: Db, ticket: TicketDocument): Promise<PublicTicket> {
  const buyer = await findUserById(db, ticket.buyerId);
  if (!buyer) throw new Error("Comprador no encontrado");
  return {
    id: ticket._id.toString(),
    code: ticket.code,
    eventName: ticket.eventName,
    purchasedAt: ticket.purchasedAt.toISOString(),
    paidPrice: fromCents(ticket.paidPriceCents),
    buyer: {
      dni: buyer.dni,
      firstName: buyer.firstName,
      lastName: buyer.lastName,
      email: buyer.email,
    },
  };
}

export async function listTicketsByUser(
  db: Db,
  buyerId: ObjectId,
  page: number,
  limit: number
): Promise<{ items: PublicTicket[]; total: number }> {
  const collection = db.collection<TicketDocument>("tickets");
  const filter = { buyerId };
  const total = await collection.countDocuments(filter);
  const tickets = await collection
    .find(filter)
    .sort({ purchasedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  const items = await Promise.all(tickets.map((ticket) => toPublicTicket(db, ticket)));
  return { items, total };
}

export async function getTicketById(db: Db, id: ObjectId): Promise<TicketDocument | null> {
  return db.collection<TicketDocument>("tickets").findOne({ _id: id });
}

export async function listAllTickets(
  db: Db,
  page: number,
  limit: number
): Promise<{ items: PublicTicket[]; total: number }> {
  const collection = db.collection<TicketDocument>("tickets");
  const total = await collection.countDocuments();
  const tickets = await collection
    .find()
    .sort({ purchasedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  const items = await Promise.all(tickets.map((ticket) => toPublicTicket(db, ticket)));
  return { items, total };
}

export async function searchUsers(
  db: Db,
  query: string,
  page: number,
  limit: number
): Promise<{ items: PublicUser[]; total: number }> {
  const collection = db.collection<UserDocument>("users");
  const trimmed = query.trim();
  const filter = trimmed
    ? {
        $or: [
          { dni: { $regex: escapeRegex(trimmed), $options: "i" } },
          { firstName: { $regex: escapeRegex(trimmed), $options: "i" } },
          { lastName: { $regex: escapeRegex(trimmed), $options: "i" } },
          {
            $expr: {
              $regexMatch: {
                input: { $concat: ["$firstName", " ", "$lastName"] },
                regex: escapeRegex(trimmed),
                options: "i",
              },
            },
          },
        ],
      }
    : {};

  const total = await collection.countDocuments(filter);
  const users = await collection
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return { items: users.map(toPublicUser), total };
}

export async function getAdminStats(db: Db) {
  const config = await getConfig(db);
  const tickets = db.collection<TicketDocument>("tickets");
  const soldTickets = await tickets.find().toArray();
  const revenueCents = soldTickets.reduce((sum, ticket) => sum + ticket.paidPriceCents, 0);

  return {
    ticketsSold: config.soldCount,
    revenue: fromCents(revenueCents),
    availableTickets: Math.max(config.capacity - config.soldCount, 0),
    config: {
      eventName: config.eventName,
      eventDate: config.eventDate.toISOString(),
      capacity: config.capacity,
      basePrice: fromCents(config.basePriceCents),
      increment: fromCents(config.incrementCents),
    },
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
