import { describe, it, expect, beforeEach } from "vitest";
import { query } from "../src/db";
import { tools, getToolByName } from "../src/registry";

const ejecutar = (nombre: string, args: Record<string, any>) => {
  const tool = getToolByName(nombre);
  expect(tool, `tool ${nombre} registrada`).toBeDefined();
  return Promise.resolve(tool!.execute(args)).then((r) => JSON.parse(String(r)));
};

beforeEach(async () => {
  await query("DELETE FROM historial; DELETE FROM turnos; DELETE FROM pacientes;");
});

describe("registro de tools", () => {
  it("tiene las 7 tools esperadas", () => {
    const nombres = tools.map((t) => t.definition.function.name);
    expect(nombres).toEqual([
      "consultar_info_negocio",
      "consultar_disponibilidad",
      "crear_turno",
      "consultar_turnos_paciente",
      "cancelar_turno",
      "consultar_historial",
      "escalar_a_humano",
    ]);
  });
});

describe("consultar_info_negocio", () => {
  it("devuelve datos del consultorio", async () => {
    const res = await ejecutar("consultar_info_negocio", {});
    expect(res).toHaveProperty("nombre");
    expect(res).toHaveProperty("horario");
    expect(res).toHaveProperty("direccion");
  });
});

describe("consultar_disponibilidad", () => {
  it("devuelve horarios libres para una fecha válida", async () => {
    const res = await ejecutar("consultar_disponibilidad", { fecha: "2026-09-10" });
    expect(res.ok ?? true).toBe(true);
    expect(Array.isArray(res.horarios_libres)).toBe(true);
    expect(res.horarios_libres.length).toBeGreaterThan(0);
  });

  it("rechaza una fecha inválida", async () => {
    const res = await ejecutar("consultar_disponibilidad", { fecha: "10/09/2026" });
    expect(res.ok).toBe(false);
  });
});

describe("crear_turno (confirmación en 2 pasos)", () => {
  const FECHA = "2026-09-20";

  async function contarTurnos(): Promise<number> {
    const filas = await query<{ c: number }>(
      "SELECT COUNT(*)::int AS c FROM turnos"
    );
    return filas[0].c;
  }

  it("rechaza agendar sin confirmado=true", async () => {
    const res = await ejecutar("crear_turno", {
      nombre_paciente: "Ana Ruiz",
      telefono: "+5492235550303",
      fecha: FECHA,
      hora: "10:00",
      motivo: "Consulta",
    });
    expect(res.ok).toBe(false);
    expect(await contarTurnos()).toBe(0);
  });

  it("rechaza hora fuera de los bloques válidos", async () => {
    const res = await ejecutar("crear_turno", {
      nombre_paciente: "Ana Ruiz",
      telefono: "+5492235550303",
      fecha: FECHA,
      hora: "10:15",
      motivo: "Consulta",
      confirmado: true,
    });
    expect(res.ok).toBe(false);
  });

  it("rechaza teléfono inválido", async () => {
    const res = await ejecutar("crear_turno", {
      nombre_paciente: "Ana Ruiz",
      telefono: "abc",
      fecha: FECHA,
      hora: "10:00",
      motivo: "Consulta",
      confirmado: true,
    });
    expect(res.ok).toBe(false);
  });

  it("agenda con confirmado=true y crea el paciente de ser necesario", async () => {
    const res = await ejecutar("crear_turno", {
      nombre_paciente: "Ana Ruiz",
      telefono: "549 223 555-0303",
      fecha: FECHA,
      hora: "10:00",
      motivo: "Consulta de rutina",
      confirmado: true,
    });
    expect(res.ok).toBe(true);
    expect(res.turno_id).toBeDefined();
  });

  it("evita la doble reserva del mismo horario", async () => {
    const args = {
      nombre_paciente: "Ana Ruiz",
      telefono: "+5492235550303",
      fecha: FECHA,
      hora: "11:00",
      motivo: "Consulta",
      confirmado: true,
    };
    const primera = await ejecutar("crear_turno", args);
    expect(primera.ok).toBe(true);
    const segunda = await ejecutar("crear_turno", { ...args, nombre_paciente: "Otro" });
    expect(segunda.ok).toBe(false);
    expect(segunda.error).toMatch(/ocupado/i);
  });
});

describe("consultar_turnos_paciente", () => {
  it("devuelve los turnos de un paciente con formato de teléfono distinto", async () => {
    await ejecutar("crear_turno", {
      nombre_paciente: "Pedro Suárez",
      telefono: "+54 9 223 555-0404",
      fecha: "2026-09-25",
      hora: "09:30",
      motivo: "Control",
      confirmado: true,
    });
    const res = await ejecutar("consultar_turnos_paciente", {
      telefono: "+5492235550404",
    });
    expect(res.ok).toBe(true);
    expect(res.turnos.length).toBe(1);
    expect(res.turnos[0].fecha).toBe("2026-09-25");
  });

  it("error claro si el paciente no existe", async () => {
    const res = await ejecutar("consultar_turnos_paciente", {
      telefono: "+5492235550999",
    });
    expect(res.ok).toBe(false);
  });
});

describe("cancelar_turno (confirmación en 2 pasos)", () => {
  it("rechaza cancelar sin confirmado=true", async () => {
    const creado = await ejecutar("crear_turno", {
      nombre_paciente: "Lucía Díaz",
      telefono: "+5492235550505",
      fecha: "2026-10-01",
      hora: "14:00",
      motivo: "Dolor de cabeza",
      confirmado: true,
    });
    const sinConfirmar = await ejecutar("cancelar_turno", { turno_id: creado.turno_id });
    expect(sinConfirmar.ok).toBe(false);
    const filas = await query<{ estado: string }>(
      "SELECT estado FROM turnos WHERE id = $1",
      [creado.turno_id]
    );
    expect(filas[0].estado).toBe("confirmado");
  });

  it("cancela con confirmado=true", async () => {
    const creado = await ejecutar("crear_turno", {
      nombre_paciente: "Lucía Díaz",
      telefono: "+5492235550505",
      fecha: "2026-10-01",
      hora: "14:00",
      motivo: "Dolor de cabeza",
      confirmado: true,
    });
    const res = await ejecutar("cancelar_turno", { turno_id: creado.turno_id, confirmado: true });
    expect(res.ok).toBe(true);
    const filas = await query<{ estado: string }>(
      "SELECT estado FROM turnos WHERE id = $1",
      [creado.turno_id]
    );
    expect(filas[0].estado).toBe("cancelado");
  });

  it("error si el turno no existe", async () => {
    const res = await ejecutar("cancelar_turno", { turno_id: 999, confirmado: true });
    expect(res.ok).toBe(false);
  });
});

describe("escalar_a_humano", () => {
  it("deriva la conversación", async () => {
    const res = await ejecutar("escalar_a_humano", { motivo: "El paciente pide algo fuera de alcance" });
    expect(res.ok).toBe(true);
  });
});