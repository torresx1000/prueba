import type { Request, Response, NextFunction, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import type { Db, ObjectId } from "mongodb";
import { ObjectId as MongoObjectId } from "mongodb";
import type { UserDocument, UserRole } from "../domain/types.js";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-ticket-secret";

export type AuthRequest = Request & {
  db: Db;
  user?: UserDocument;
};

export function signToken(userId: ObjectId): string {
  return jwt.sign({ sub: userId.toString() }, JWT_SECRET, { expiresIn: "7d" });
}

export function requireDb(db: Db | null): RequestHandler {
  return (_req, res, next) => {
    if (!db) {
      res.status(503).json({ error: "Base de datos no disponible" });
      return;
    }
    next();
  };
}

export function attachDb(db: Db): RequestHandler {
  return (req, _res, next) => {
    (req as AuthRequest).db = db;
    next();
  };
}

export const authenticate: RequestHandler = async (req, res, next) => {
  const authReq = req as AuthRequest;
  const header = authReq.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "No autenticado" });
    return;
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
    const user = await authReq.db.collection<UserDocument>("users").findOne({ _id: new MongoObjectId(payload.sub) });
    if (!user) {
      res.status(401).json({ error: "Sesion invalida" });
      return;
    }
    authReq.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Sesion invalida" });
  }
};

export function requireRole(role: UserRole): RequestHandler {
  return (req, res, next) => {
    const authReq = req as AuthRequest;
    if (!authReq.user || authReq.user.role !== role) {
      res.status(403).json({ error: "No autorizado" });
      return;
    }
    next();
  };
}

export function parsePage(value: unknown, fallback = 1): number {
  const page = Number(value);
  return Number.isFinite(page) && page > 0 ? Math.floor(page) : fallback;
}

export function parseLimit(value: unknown, fallback = 8): number {
  const limit = Number(value);
  return Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 50) : fallback;
}
