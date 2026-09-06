import Database from "better-sqlite3";
import path from "path";
import { ChatMessage } from "./types";

// Ruta configurable por env (util para tests y para server en el futuro).
// Ej: MEDAGENT_DB_PATH=:memory: o MEDAGENT_DB_PATH=/data/medagent.db
const dbPathFromEnv = process.env.MEDAGENT_DB_PATH;
const dbPath =
  dbPathFromEnv === ":memory:"
    ? ":memory:"
    : dbPathFromEnv || path.join(__dirname, "..", "medagent.db");

export const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

// --- Esquema ---
db.exec(`
CREATE TABLE IF NOT EXISTS pacientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL UNIQUE,
  dni TEXT
);

CREATE TABLE IF NOT EXISTS turnos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT NOT NULL,
  motivo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'confirmado',
  FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
);

CREATE TABLE IF NOT EXISTS historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL,
  fecha TEXT NOT NULL,
  diagnostico TEXT NOT NULL,
  notas TEXT,
  FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
);

CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY,
  mensajes TEXT NOT NULL,
  actualizada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// --- Sesiones persistentes ---
// El historial de cada conversación vive en la tabla `sesiones`, así el
// agente sobrevive a reinicios del proceso (a diferencia del Map en memoria).

const stmtGetSesion = db.prepare(
  "SELECT mensajes FROM sesiones WHERE id = ?"
);
const stmtUpsertSesion = db.prepare(
  `INSERT INTO sesiones (id, mensajes, actualizada_en)
   VALUES (?, ?, datetime('now'))
   ON CONFLICT(id) DO UPDATE SET mensajes = excluded.mensajes, actualizada_en = datetime('now')`
);

export function cargarSesion(sessionId: string): ChatMessage[] | null {
  const fila = stmtGetSesion.get(sessionId) as { mensajes: string } | undefined;
  if (!fila) return null;
  try {
    return JSON.parse(fila.mensajes) as ChatMessage[];
  } catch {
    return null;
  }
}

export function guardarSesion(sessionId: string, mensajes: ChatMessage[]) {
  stmtUpsertSesion.run(sessionId, JSON.stringify(mensajes));
}

export function borrarSesion(sessionId: string) {
  db.prepare("DELETE FROM sesiones WHERE id = ?").run(sessionId);
}
