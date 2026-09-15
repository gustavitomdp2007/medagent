import { describe, it, expect, vi, beforeEach } from "vitest";
import { query } from "../src/db";

// Fake del agente: no queremos llamar al modelo real en los tests. Solo
// verificamos el contrato HTTP del webhook.
const mockResponder = vi.fn().mockResolvedValue("Respuesta de prueba del agente");
const mockReiniciar = vi.fn();

vi.mock("../src/agent", () => ({
  responderMensaje: (...args: unknown[]) => mockResponder(...args),
  reiniciarConversacion: (...args: unknown[]) => mockReiniciar(...args),
}));

import { crearApp } from "../src/server";
import request from "supertest";

beforeEach(async () => {
  await query("DELETE FROM sesiones; DELETE FROM historial; DELETE FROM turnos; DELETE FROM pacientes;");
  vi.clearAllMocks();
});

describe("webhook HTTP", () => {
  it("GET /health responde ok", async () => {
    const res = await request(crearApp()).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.servicio).toBe("medagent");
  });

  it("POST /webhook responde con la respuesta del agente", async () => {
    const res = await request(crearApp())
      .post("/webhook")
      .send({ from: "5492235550101", message: "Hola, quiero un turno" });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.from).toBe("5492235550101");
    expect(res.body.respuesta).toBe("Respuesta de prueba del agente");
    expect(mockResponder).toHaveBeenCalledWith(
      "Hola, quiero un turno",
      "5492235550101"
    );
  });

  it("POST /webhook rechaza payload sin from", async () => {
    const res = await request(crearApp()).post("/webhook").send({ message: "hola" });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(mockResponder).not.toHaveBeenCalled();
  });

  it("POST /webhook rechaza payload sin message", async () => {
    const res = await request(crearApp()).post("/webhook").send({ from: "5492235550101" });
    expect(res.status).toBe(400);
    expect(mockResponder).not.toHaveBeenCalled();
  });

  it("POST /reset reinicia la conversación", async () => {
    const res = await request(crearApp()).post("/reset").send({ from: "5492235550101" });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(mockReiniciar).toHaveBeenCalledWith("5492235550101");
  });
});