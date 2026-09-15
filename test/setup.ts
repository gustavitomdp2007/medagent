import { afterAll, beforeAll } from "vitest";
import { pool, initDb } from "../src/db";

// La base de test (medagent_test) la define vitest.config.mjs vía test.env.
// Antes de cada archivo de test se asegura que el schema exista.
beforeAll(async () => {
  await initDb();
});

// Cierra el pool al final para que vitest no cuelgue por conexiones abiertas.
afterAll(async () => {
  try {
    await pool.end();
  } catch {
    // ya cerrado
  }
});