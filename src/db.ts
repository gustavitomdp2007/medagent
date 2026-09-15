import "dotenv/config";
import { Pool } from "pg";
import { ChatMessage } from "./types";

// Conexión a Postgres configurable por env (util para tests y para server).
// Ej: MEDAGENT_DATABASE_URL=postgres://user:pass@host:5432/medagent
const DATABASE_URL =
  process.env.MEDAGENT_DATABASE_URL ||
  "postgres://postgres:postgres@localhost:5432/medagent";

export const pool = new Pool({ connectionString: DATABASE_URL });

// Si un cliente del pool muere por un error idle, no tumbamos el proceso.
pool.on("error", (err) => {
  console.error("Error de cliente PostgreSQL (pool):", err);
});

// Helper genérico: ejecuta una query con $1..$n y devuelve las filas.
export async function query<T = any>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await pool.query(text, params as any[]);
  return res.rows as T[];
}

// --- Esquema (idempotente, se corre al arrancar y en `npm run db:migrate`) ---
export async function initDb(): Promise<void> {
  await pool.query(`
CREATE TABLE IF NOT EXISTS pacientes (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL UNIQUE,
  dni TEXT
);

CREATE TABLE IF NOT EXISTS turnos (
  id SERIAL PRIMARY KEY,
  paciente_id INTEGER NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT NOT NULL,
  motivo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'confirmado',
  FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
);

CREATE TABLE IF NOT EXISTS historial (
  id SERIAL PRIMARY KEY,
  paciente_id INTEGER NOT NULL,
  fecha TEXT NOT NULL,
  diagnostico TEXT NOT NULL,
  notas TEXT,
  FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
);

CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY,
  mensajes TEXT NOT NULL,
  actualizada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
`);
}

// --- Sesiones persistentes ---
// El historial de cada conversación vive en la tabla `sesiones`, así el
// agente sobrevive a reinicios del proceso. (fecha/hora se guardan como TEXT
// con formato validado YYYY-MM-DD / HH:MM para no cambiar el comportamiento
// del agente y no meterse con zonas horarias.)

export async function cargarSesion(sessionId: string): Promise<ChatMessage[] | null> {
  const filas = await query<{ mensajes: string }>(
    "SELECT mensajes FROM sesiones WHERE id = $1",
    [sessionId]
  );
  if (!filas[0]) return null;
  try {
    return JSON.parse(filas[0].mensajes) as ChatMessage[];
  } catch {
    return null;
  }
}

export async function guardarSesion(sessionId: string, mensajes: ChatMessage[]) {
  await query(
    `INSERT INTO sesiones (id, mensajes, actualizada_en)
     VALUES ($1, $2, now())
     ON CONFLICT (id) DO UPDATE SET mensajes = EXCLUDED.mensajes, actualizada_en = now()`,
    [sessionId, JSON.stringify(mensajes)]
  );
}

export async function borrarSesion(sessionId: string) {
  await query("DELETE FROM sesiones WHERE id = $1", [sessionId]);
}