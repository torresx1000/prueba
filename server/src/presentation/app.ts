import express from "express";
import cors from "cors";
import type { Db } from "mongodb";
import { attachDb, requireDb } from "./middleware.js";
import { createApiRouter } from "./routes.js";

export function createApp(db: Db | null) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/", (_req, res) => {
    res.send(db ? "Tickets API (DB connected)" : "Tickets API (No DB)");
  });

  if (db) {
    app.use("/api", requireDb(db), attachDb(db), createApiRouter());
  } else {
    app.use("/api", (_req, res) => {
      res.status(503).json({ error: "Base de datos no disponible" });
    });
  }

  return app;
}
