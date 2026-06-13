import { randomUUID } from "crypto";
import { Router, type RequestHandler } from "express";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { currentPriceCents, toCents } from "../domain/money.js";
import type { EventConfigDocument, TicketDocument } from "../domain/types.js";
import {
  createUser,
  findUserByEmail,
  getConfig,
  getPublicEvent,
  getTicketById,
  listAllTickets,
  listTicketsByUser,
  searchUsers,
  toPublicTicket,
  toPublicUser,
  getAdminStats,
} from "../infrastructure/repositories.js";
import {
  authenticate,
  parseLimit,
  parsePage,
  requireRole,
  signToken,
  type AuthRequest,
} from "./middleware.js";

function createTicketCode(): string {
  return `TKT-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function withAuth(handler: (req: AuthRequest, res: Parameters<RequestHandler>[1]) => Promise<void> | void): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req as AuthRequest, res)).catch(next);
  };
}

export function createApiRouter(): Router {
  const router = Router();

  router.get("/public/event", withAuth(async (req, res) => {
    res.json(await getPublicEvent(req.db));
  }));

  router.post("/auth/register", withAuth(async (req, res) => {
    const { dni, email, firstName, lastName, password } = req.body ?? {};
    if (!dni || !email || !firstName || !lastName || !password) {
      res.status(400).json({ error: "Datos incompletos" });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: "La contrasena debe tener al menos 6 caracteres" });
      return;
    }

    const existing = await findUserByEmail(req.db, String(email));
    if (existing) {
      res.status(409).json({ error: "El correo ya esta registrado" });
      return;
    }

    const user = await createUser(req.db, {
      dni: String(dni),
      email: String(email),
      firstName: String(firstName),
      lastName: String(lastName),
      passwordHash: await bcrypt.hash(String(password), 10),
    });

    res.status(201).json({ token: signToken(user._id), user: toPublicUser(user) });
  }));

  router.post("/auth/login", withAuth(async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: "Correo y contrasena requeridos" });
      return;
    }

    const user = await findUserByEmail(req.db, String(email));
    if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
      res.status(401).json({ error: "Credenciales invalidas" });
      return;
    }
    res.json({ token: signToken(user._id), user: toPublicUser(user) });
  }));

  router.get("/auth/me", authenticate, withAuth(async (req, res) => {
    res.json({ user: toPublicUser(req.user!) });
  }));

  router.post("/tickets", authenticate, withAuth(async (req, res) => {
    const configCollection = req.db.collection<EventConfigDocument>("config");
    const ticketsCollection = req.db.collection<TicketDocument>("tickets");
    const config = await getConfig(req.db);

    if (config.soldCount >= config.capacity) {
      res.status(409).json({ error: "No hay tickets disponibles" });
      return;
    }

    const paidPriceCents = currentPriceCents(
      config.basePriceCents,
      config.incrementCents,
      config.soldCount
    );

    const updateResult = await configCollection.updateOne(
      { _id: "event-config", soldCount: { $lt: config.capacity } },
      { $inc: { soldCount: 1 } }
    );

    if (updateResult.modifiedCount === 0) {
      res.status(409).json({ error: "No hay tickets disponibles" });
      return;
    }

    const ticketResult = await ticketsCollection.insertOne({
      code: createTicketCode(),
      buyerId: req.user!._id,
      eventName: config.eventName,
      purchasedAt: new Date(),
      paidPriceCents,
    } as unknown as TicketDocument);

    const ticket = await ticketsCollection.findOne({ _id: ticketResult.insertedId });
    if (!ticket) {
      res.status(500).json({ error: "No se pudo crear el ticket" });
      return;
    }

    res.status(201).json({ ticket: await toPublicTicket(req.db, ticket) });
  }));

  router.get("/tickets", authenticate, withAuth(async (req, res) => {
    const page = parsePage(req.query.page);
    const limit = parseLimit(req.query.limit);
    const result = await listTicketsByUser(req.db, req.user!._id, page, limit);
    res.json({ ...result, page, limit });
  }));

  router.get("/tickets/:id", authenticate, withAuth(async (req, res) => {
    const ticketId = String(req.params.id);
    if (!ObjectId.isValid(ticketId)) {
      res.status(404).json({ error: "Ticket no encontrado" });
      return;
    }

    const ticket = await getTicketById(req.db, new ObjectId(ticketId));
    if (!ticket || !ticket.buyerId.equals(req.user!._id)) {
      res.status(403).json({ error: "No autorizado" });
      return;
    }

    res.json({ ticket: await toPublicTicket(req.db, ticket) });
  }));

  router.get("/admin/stats", authenticate, requireRole("admin"), withAuth(async (req, res) => {
    res.json(await getAdminStats(req.db));
  }));

  router.get("/admin/sales", authenticate, requireRole("admin"), withAuth(async (req, res) => {
    const page = parsePage(req.query.page);
    const limit = parseLimit(req.query.limit);
    const result = await listAllTickets(req.db, page, limit);
    res.json({ ...result, page, limit });
  }));

  router.put("/admin/config", authenticate, requireRole("admin"), withAuth(async (req, res) => {
    const { eventName, eventDate, capacity, basePrice, increment } = req.body ?? {};
    if (!eventName || !eventDate || capacity == null || basePrice == null || increment == null) {
      res.status(400).json({ error: "Datos incompletos" });
      return;
    }

    const config = await getConfig(req.db);
    if (Number(capacity) < config.soldCount) {
      res.status(400).json({ error: "El aforo no puede ser menor a los tickets vendidos" });
      return;
    }

    await req.db.collection<EventConfigDocument>("config").updateOne(
      { _id: "event-config" },
      {
        $set: {
          eventName: String(eventName),
          eventDate: new Date(String(eventDate)),
          capacity: Number(capacity),
          basePriceCents: toCents(Number(basePrice)),
          incrementCents: toCents(Number(increment)),
        },
      }
    );

    res.json(await getAdminStats(req.db));
  }));

  router.get("/users/search", authenticate, requireRole("admin"), withAuth(async (req, res) => {
    const page = parsePage(req.query.page);
    const limit = parseLimit(req.query.limit);
    const q = String(req.query.q ?? "");
    const result = await searchUsers(req.db, q, page, limit);
    res.json({ ...result, page, limit });
  }));

  return router;
}
