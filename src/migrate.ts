import { initDb, pool } from "./db";

// Aplica el esquema (idempotente) a la base apuntada por MEDAGENT_DATABASE_URL.
async function main() {
  await initDb();
  console.log("✅ Schema aplicado (tablas pacientes, turnos, historial, sesiones).");
}

main()
  .then(() => pool.end())
  .catch((err) => {
    console.error("No pude conectarme a Postgres. ¿Está corriendo? (npm run db:create)", err);
    process.exit(1);
  });