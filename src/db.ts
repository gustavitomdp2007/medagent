import Database from "better-sqlite3";
import path from "path";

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
`);
