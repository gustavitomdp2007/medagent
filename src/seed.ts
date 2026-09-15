import { query, pool, initDb } from "./db";

// Limpia y carga datos de ejemplo para probar el agente.
// Advertencia: borra lo que haya en la base (`npm run seed` nunca sobre datos reales).
async function main() {
  await initDb();
  await query(
    "DELETE FROM sesiones; DELETE FROM historial; DELETE FROM turnos; DELETE FROM pacientes;"
  );

  const p1 = await query<{ id: number }>(
    "INSERT INTO pacientes (nombre, telefono, dni) VALUES ($1, $2, $3) RETURNING id",
    ["Juan Pérez", "+5492235550101", "30111222"]
  );
  const p2 = await query<{ id: number }>(
    "INSERT INTO pacientes (nombre, telefono, dni) VALUES ($1, $2, $3) RETURNING id",
    ["María Gómez", "+5492235550102", "28999888"]
  );

  await query(
    "INSERT INTO turnos (paciente_id, fecha, hora, motivo, estado) VALUES ($1, $2, $3, $4, $5)",
    [p1[0].id, "2026-09-02", "10:00", "Control anual", "confirmado"]
  );
  await query(
    "INSERT INTO turnos (paciente_id, fecha, hora, motivo, estado) VALUES ($1, $2, $3, $4, $5)",
    [p2[0].id, "2026-09-03", "15:30", "Dolor lumbar", "confirmado"]
  );

  await query(
    "INSERT INTO historial (paciente_id, fecha, diagnostico, notas) VALUES ($1, $2, $3, $4)",
    [
      p1[0].id,
      "2025-09-01",
      "Control anual sin hallazgos",
      "Se recomienda repetir análisis de rutina en 12 meses.",
    ]
  );
  await query(
    "INSERT INTO historial (paciente_id, fecha, diagnostico, notas) VALUES ($1, $2, $3, $4)",
    [p2[0].id, "2026-02-14", "Lumbalgia leve", "Indicado reposo relativo y antiinflamatorio por 5 días."]
  );

  console.log("✅ Datos de prueba cargados: 2 pacientes, 2 turnos, 2 registros de historial.");
}

main()
  .then(() => pool.end())
  .catch((err) => {
    console.error("Error cargando datos de prueba:", err);
    process.exit(1);
  });