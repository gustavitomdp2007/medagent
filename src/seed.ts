import { db } from "./db";

// Limpia y carga datos de ejemplo para probar el agente
db.exec("DELETE FROM historial; DELETE FROM turnos; DELETE FROM pacientes;");

const insertPaciente = db.prepare(
  "INSERT INTO pacientes (nombre, telefono, dni) VALUES (?, ?, ?)"
);
const p1 = insertPaciente.run("Juan Pérez", "+5492235550101", "30111222");
const p2 = insertPaciente.run("María Gómez", "+5492235550102", "28999888");

const insertTurno = db.prepare(
  "INSERT INTO turnos (paciente_id, fecha, hora, motivo, estado) VALUES (?, ?, ?, ?, ?)"
);
insertTurno.run(p1.lastInsertRowid, "2026-09-02", "10:00", "Control anual", "confirmado");
insertTurno.run(p2.lastInsertRowid, "2026-09-03", "15:30", "Dolor lumbar", "confirmado");

const insertHistorial = db.prepare(
  "INSERT INTO historial (paciente_id, fecha, diagnostico, notas) VALUES (?, ?, ?, ?)"
);
insertHistorial.run(
  p1.lastInsertRowid,
  "2025-09-01",
  "Control anual sin hallazgos",
  "Se recomienda repetir análisis de rutina en 12 meses."
);
insertHistorial.run(
  p2.lastInsertRowid,
  "2026-02-14",
  "Lumbalgia leve",
  "Indicado reposo relativo y antiinflamatorio por 5 días."
);

console.log("✅ Datos de prueba cargados: 2 pacientes, 2 turnos, 2 registros de historial.");
