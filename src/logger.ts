import fs from "fs";
import path from "path";

// Ruta de log configurable. Por defecto ./medagent.log (ya ignorado por git).
const LOG_PATH =
  process.env.MEDAGENT_LOG_PATH || path.join(__dirname, "..", "medagent.log");

// Loguea a archivo Y a consola (mismo formato que antes para no cambiar la demo).
// Un error de logging nunca debe romper el agente.
export function log(tag: string, data: unknown) {
  const payload =
    typeof data === "string" ? data : JSON.stringify(data, null, 2);
  try {
    fs.appendFileSync(LOG_PATH, `${new Date().toISOString()} [${tag}]\n${payload}\n\n`, "utf8");
  } catch (err) {
    console.error("No se pudo escribir el log:", err);
  }
  console.log(`\n[${tag}]`, payload);
}