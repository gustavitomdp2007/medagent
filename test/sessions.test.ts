import { describe, it, expect, beforeEach } from "vitest";
import { db, cargarSesion, guardarSesion, borrarSesion } from "../src/db";

beforeEach(() => {
  db.exec("DELETE FROM sesiones;");
});

describe("persistencia de sesiones", () => {
  it("guarda y recupera un historial en SQLite", () => {
    const historial = [
      { role: "system", content: "Sos el asistente" },
      { role: "user", content: "Hola" },
      { role: "assistant", content: "Hola, ¿en qué te ayudo?" },
    ];
    guardarSesion("tel-123", historial);

    const recuperado = cargarSesion("tel-123");
    expect(recuperado).toEqual(historial);
  });

  it("devuelve null si la sesión no existe", () => {
    expect(cargarSesion("no-existe")).toBeNull();
  });

  it("sobreescribe el historial al guardar de nuevo (upsert)", () => {
    guardarSesion("tel-123", [{ role: "system", content: "v1" }]);
    guardarSesion("tel-123", [
      { role: "system", content: "v1" },
      { role: "user", content: "nuevo mensaje" },
    ]);

    const recuperado = cargarSesion("tel-123");
    expect(recuperado).toHaveLength(2);
    expect(recuperado![1].content).toBe("nuevo mensaje");
  });

  it("borra una sesión", () => {
    guardarSesion("tel-456", [{ role: "system", content: "x" }]);
    borrarSesion("tel-456");
    expect(cargarSesion("tel-456")).toBeNull();
  });

  it("mantiene sesiones independientes entre sí", () => {
    guardarSesion("a", [{ role: "system", content: "sesión A" }]);
    guardarSesion("b", [{ role: "system", content: "sesión B" }]);
    expect(cargarSesion("a")![0].content).toBe("sesión A");
    expect(cargarSesion("b")![0].content).toBe("sesión B");
  });
});