import "dotenv/config";
import express from "express";
import { initDb } from "./db"; // asegura que las tablas existan al arrancar
import { responderMensaje, reiniciarConversacion } from "./agent";
import { log } from "./logger";

const PORT = Number(process.env.PORT || 3000);

// Factory del app Express, exportada para poder testearla (abrir el servidor
// en otro puerto dentro de los tests) sin tener que escuchar al importar.
export function crearApp() {
  const app = express();

  app.use(express.json());

  // Endpoint de salud: útil para monitoreo y para validar que el server está
  // arriba al desplegar (también lo puede pinguear un load balancer).
  app.get("/health", (_req, res) => {
    res.json({ ok: true, servicio: "medagent", ahora: new Date().toISOString() });
  });

  // Webhook de mensajes entrantes. Espera un JSON estilo:
  //   { "from": "5492235550101", "message": "Hola, quiero un turno" }
  // `from` identifica la sesión (en WhatsApp sería el teléfono del paciente,
  // y llegaría automáticamente del canal, no escrito por el usuario).
  // Responde 200 con la respuesta del agente, o 400 si el payload es inválido.
  app.post("/webhook", async (req, res) => {
    const { from, message } = req.body || {};

    if (typeof from !== "string" || !from.trim()) {
      res.status(400).json({ ok: false, error: "Falta el campo 'from'." });
      return;
    }
    if (typeof message !== "string" || !message.trim()) {
      res.status(400).json({ ok: false, error: "Falta el campo 'message'." });
      return;
    }

    log("WEBHOOK_ENTRADA", { from, message });

    try {
      const respuesta = await responderMensaje(message.trim(), from.trim());
      log("WEBHOOK_SALIDA", { from, respuesta });
      res.json({ ok: true, from, respuesta });
    } catch (err) {
      log("WEBHOOK_ERROR", err);
      res
        .status(500)
        .json({ ok: false, error: "Error procesando el mensaje. Intentá de nuevo." });
    }
  });

  // Reinicia la conversación de una sesión (útil para testing o si el paciente
  // pide "empezar de cero" y querés forzar un borrado externo).
  app.post("/reset", async (req, res) => {
    const { from } = req.body || {};
    if (typeof from !== "string" || !from.trim()) {
      res.status(400).json({ ok: false, error: "Falta el campo 'from'." });
      return;
    }
    await reiniciarConversacion(from.trim());
    res.json({ ok: true, mensaje: `Conversación de ${from} reiniciada.` });
  });

  return app;
}

// Solo escucha cuando se ejecuta directamente (`npm run serve`), no cuando lo
// importamos en los tests.
if (require.main === module) {
  initDb()
    .then(() => {
      const app = crearApp();
      app.listen(PORT, () => {
        console.log(`🏥 MedAgent webhook escuchando en http://localhost:${PORT}`);
        console.log(`   POST /webhook  -> { "from": "<telefono>", "message": "..." }`);
        console.log(`   GET  /health   -> estado del servicio`);
        console.log(`   POST /reset    -> { "from": "<telefono>" } (reinicia la sesión)`);
      });
    })
    .catch((err) => {
      console.error("No pude conectarme a Postgres. ¿Está corriendo? (npm run db:create)", err);
      process.exit(1);
    });
}