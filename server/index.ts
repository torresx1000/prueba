import { closeDatabase, connectDatabase } from "./src/infrastructure/database.js";
import { seedDatabase } from "./src/infrastructure/seed.js";
import { createApp } from "./src/presentation/app.js";

const PORT = Number(process.env.PORT) || 3000;

async function main() {
  const db = await connectDatabase();
  if (db) await seedDatabase(db);

  const app = createApp(db);
  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  process.on("SIGINT", async () => {
    await closeDatabase();
    server.close(() => process.exit(0));
  });
}

main().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
