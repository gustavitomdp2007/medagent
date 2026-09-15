import "dotenv/config";
import { Client } from "pg";

// Crea la base de datos si no existe. Uso:
//   npm run db:create                     -> usa la base del MEDAGENT_DATABASE_URL
//   npm run db:create -- medagent_test    -> crea una base con ese nombre
const url =
  process.env.MEDAGENT_DATABASE_URL ||
  "postgres://postgres:postgres@localhost:5432/medagent";
const override = process.argv[2];
const parsedUrl = new URL(url);
const dbName = override || parsedUrl.pathname.replace(/^\//, "") || "medagent";

async function main() {
  // Nos conectamos a la base de administración `postgres`, porque no
  // podemos crear una base conectándonos a la base misma.
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();

  const existe = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (existe.rowCount) {
    console.log(`✅ La base "${dbName}" ya existe.`);
  } else {
    await client.query(`CREATE DATABASE "${dbName}"`);
    console.log(`✅ Base "${dbName}" creada.`);
  }
  await client.end();
}

main().catch((err) => {
  console.error(
    "No pude conectarme a Postgres. ¿Está corriendo? (ej: docker compose up -d)",
    err
  );
  process.exit(1);
});