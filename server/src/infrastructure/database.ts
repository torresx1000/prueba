import dns from "dns";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { MongoClient, ServerApiVersion, type Db } from "mongodb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const MONGO_URI = process.env.MONGO_URI ?? "mongodb://localhost:27017";
const DB_NAME = process.env.DB_NAME ?? "mydb";

if (MONGO_URI.startsWith("mongodb+srv://")) {
  const servers = (process.env.DNS_SERVERS ?? "8.8.8.8,8.8.4.4")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (servers.length > 0) dns.setServers(servers);
}

const client = new MongoClient(MONGO_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

export async function connectDatabase(): Promise<Db | null> {
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    console.log(`Connected to MongoDB — db: ${DB_NAME}`);
    return db;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("MongoDB connection failed:", err);
    if (message.includes("querySrv")) {
      console.warn(
        "No se pudo resolver el host de Atlas (DNS SRV). Verifica tu conexión a internet o define DNS_SERVERS en .env (ej: 8.8.8.8,8.8.4.4)."
      );
    } else {
      console.warn("Continuando sin conexión a la base de datos. Verifica MONGO_URI o la red.");
    }
    return null;
  }
}

export async function closeDatabase(): Promise<void> {
  try {
    await client.close();
  } catch {
    // ignore
  }
}
