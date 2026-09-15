import { describe, it, expect, beforeEach } from "vitest";
import { query, cargarSesion, guardarSesion, borrarSesion } from "../src/db";

beforeEach(async () => {
  await query("DELETE FROM sesiones;");
});

describe("persistencia de sesiones", () => {
  it("guarda y recupera un historial en Postgres", async () => {
    const historial = [
      { role: "system", content: "Sos el asistente" },
      { role: "user", content: "Hola" },
      { role: "assistant", content: "Hola, ¿en qué te ayudo?" },
    ];
    await guardarSesion("tel-123", historial);

    const recuperado = await cargarSesion("tel-123");
    expect(recuperado).toEqual(historial);
  });

  it("devuelve null si la sesión no existe", async () => {
    expect(await cargarSesion("no-existe")).toBeNull();
  });

  it("sobreescribe el historial al guardar de nuevo (upsert)", async () => {
    await guardarSesion("tel-123", [{ role: "system", content: "v1" }]);
    await guardarSesion("tel-123", [
      { role: "system", content: "v1" },
      { role: "user", content: "nuevo mensaje" },
    ]);

    const recuperado = await cargarSesion("tel-123");
    expect(recuperado).toHaveLength(2);
    expect(recuperado![1].content).toBe("nuevo mensaje");
  });

  it("borra una sesión", async () => {
    await guardarSesion("tel-456", [{ role: "system", content: "x" }]);
    await borrarSesion("tel-456");
    expect(await cargarSesion("tel-456")).toBeNull();
  });

  it("mantiene sesiones independientes entre sí", async () => {
    await guardarSesion("a", [{ role: "system", content: "sesión A" }]);
    await guardarSesion("b", [{ role: "system", content: "sesión B" }]);
    expect((await cargarSesion("a"))![0].content).toBe("sesión A");
    expect((await cargarSesion("b"))![0].content).toBe("sesión B");
  });
});