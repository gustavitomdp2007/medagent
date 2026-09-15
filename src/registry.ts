import { query } from "./db";
import { ToolHandler, Paciente, Turno } from "./types";

// --- Validación de inputs (edge-to-edge: ni el model ni el paciente
//     pueden inyectar datos inválidos en la base) ---

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
function fechaValida(fecha: string): boolean {
  if (!RE_FECHA.test(fecha)) return false;
  const d = new Date(`${fecha}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === fecha;
}

const RE_HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
// Los turnos se manejan en bloques de 30 min dentro de 09:00–17:30.
function horaValida(hora: string): boolean {
  if (!RE_HORA.test(hora)) return false;
  const [hh, mm] = hora.split(":").map(Number);
  return hh >= 9 && hh <= 17 && (mm === 0 || mm === 30);
}

function normalizarTelefono(t: string): string {
  return t.replace(/[\s()\-]/g, "");
}

// Comparación robusta por dígitos: +549 223 555-0101 === 5492235550101.
// Así no rompe con datos ya cargados con + y admite cualquier formato del input.
function soloDigitos(t: string): string {
  return t.replace(/\D/g, "");
}

function telefonoValido(t: string): boolean {
  return /^\+?\d{8,15}$/.test(normalizarTelefono(t));
}

// Helper: busca paciente por teléfono (en un caso real, el teléfono viene
// del canal de WhatsApp/chat automáticamente, no lo escribe el usuario)
async function buscarPacientePorTelefono(telefono: string): Promise<Paciente | undefined> {
  const digitos = soloDigitos(telefono);
  if (!digitos) return undefined;
  const todos = await query<Paciente>("SELECT * FROM pacientes");
  return todos.find((p) => soloDigitos(p.telefono) === digitos);
}

// --- Tool 1: consultar información general del consultorio ---
const consultarInfoNegocio: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "consultar_info_negocio",
      description:
        "Devuelve información general del consultorio: horarios de atención, dirección, y especialidades. Usar cuando el paciente pregunta por horarios, ubicación o datos generales (NO para turnos específicos).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  execute: () => {
    return JSON.stringify({
      nombre: process.env.NEGOCIO_NOMBRE || "Consultorio",
      horario: process.env.NEGOCIO_HORARIO || "No configurado",
      direccion: process.env.NEGOCIO_DIRECCION || "No configurada",
    });
  },
};

// --- Tool 2: consultar disponibilidad de turnos en una fecha ---
const consultarDisponibilidad: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "consultar_disponibilidad",
      description:
        "Consulta qué horarios están ocupados en una fecha dada, para saber qué horarios están libres antes de agendar un turno.",
      parameters: {
        type: "object",
        properties: {
          fecha: {
            type: "string",
            description: "Fecha a consultar en formato YYYY-MM-DD",
          },
        },
        required: ["fecha"],
      },
    },
  },
  execute: async (args) => {
    if (!fechaValida(args.fecha)) {
      return JSON.stringify({
        ok: false,
        error: "Fecha inválida. Indicá una fecha válida en formato YYYY-MM-DD.",
      });
    }
    const ocupados = await query<{ hora: string }>(
      "SELECT hora FROM turnos WHERE fecha = $1 AND estado = 'confirmado' ORDER BY hora",
      [args.fecha]
    );

    // Horario de atención simplificado: cada 30 min de 9 a 18
    const todos: string[] = [];
    for (let h = 9; h < 18; h++) {
      todos.push(`${String(h).padStart(2, "0")}:00`);
      todos.push(`${String(h).padStart(2, "0")}:30`);
    }
    const ocupadosSet = new Set(ocupados.map((o) => o.hora));
    const libres = todos.filter((h) => !ocupadosSet.has(h));

    return JSON.stringify({ fecha: args.fecha, horarios_libres: libres });
  },
};

// --- Tool 3: crear/agendar un turno ---
const crearTurno: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "crear_turno",
      description:
        "Agenda un turno nuevo para un paciente. Si el paciente no existe todavía en el sistema, lo crea automáticamente. IMPORTANTE: solo llamá a esta tool si el paciente ya confirmó explícitamente fecha, hora y motivo, y pasá confirmado=true. Si falta la confirmación o falta algún dato, NO llames esta tool y pedí la confirmación.",
      parameters: {
        type: "object",
        properties: {
          nombre_paciente: { type: "string", description: "Nombre completo del paciente" },
          telefono: { type: "string", description: "Teléfono de contacto del paciente" },
          fecha: { type: "string", description: "Fecha del turno en formato YYYY-MM-DD" },
          hora: { type: "string", description: "Hora del turno en formato HH:MM (bloques de 30 min, 09:00 a 17:30)" },
          motivo: { type: "string", description: "Motivo de la consulta" },
          confirmado: {
            type: "boolean",
            description: "true SOLO si el paciente confirmó explícitamente fecha, hora y motivo en el intercambio actual.",
          },
        },
        required: ["nombre_paciente", "telefono", "fecha", "hora", "motivo", "confirmado"],
      },
    },
  },
  execute: async (args) => {
    // Confirmación en 2 pasos: nunca agendar sin el "sí" explícito del paciente.
    if (args.confirmado !== true) {
      return JSON.stringify({
        ok: false,
        error:
          "Falta la confirmación del paciente. Repetile fecha, hora y motivo y pedile que confirme antes de agendar.",
      });
    }

    if (!args.nombre_paciente || typeof args.nombre_paciente !== "string") {
      return JSON.stringify({ ok: false, error: "Falta el nombre del paciente." });
    }
    if (!args.telefono || !telefonoValido(args.telefono)) {
      return JSON.stringify({
        ok: false,
        error: "Teléfono inválido. Usá un número de 8 a 15 dígitos (puede incluir + y código de país).",
      });
    }
    if (!fechaValida(args.fecha)) {
      return JSON.stringify({
        ok: false,
        error: "Fecha inválida. Indicá una fecha válida en formato YYYY-MM-DD.",
      });
    }
    if (!horaValida(args.hora)) {
      return JSON.stringify({
        ok: false,
        error: "Hora inválida. Los turnos son en bloques de 30 min de 09:00 a 17:30.",
      });
    }

    // Evitar doble reserva del mismo horario
    const choque = await query<{ id: number }>(
      "SELECT id FROM turnos WHERE fecha = $1 AND hora = $2 AND estado = 'confirmado'",
      [args.fecha, args.hora]
    );
    if (choque[0]) {
      return JSON.stringify({
        ok: false,
        error: "Ese horario ya está ocupado. Ofrecé otro horario disponible.",
      });
    }

    const telefono = normalizarTelefono(args.telefono);
    let paciente = await buscarPacientePorTelefono(telefono);
    if (!paciente) {
      const creado = await query<{ id: number }>(
        "INSERT INTO pacientes (nombre, telefono) VALUES ($1, $2) RETURNING id",
        [args.nombre_paciente, telefono]
      );
      paciente = {
        id: creado[0].id,
        nombre: args.nombre_paciente,
        telefono,
      };
    }

    const turno = await query<{ id: number }>(
      `INSERT INTO turnos (paciente_id, fecha, hora, motivo, estado)
       VALUES ($1, $2, $3, $4, 'confirmado') RETURNING id`,
      [paciente.id, args.fecha, args.hora, args.motivo]
    );

    return JSON.stringify({
      ok: true,
      turno_id: turno[0].id,
      mensaje: `Turno confirmado para ${args.nombre_paciente} el ${args.fecha} a las ${args.hora}.`,
    });
  },
};

// --- Tool 4: consultar turnos de un paciente ---
const consultarTurnosPaciente: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "consultar_turnos_paciente",
      description:
        "Busca los turnos (pasados y futuros) de un paciente a partir de su teléfono. Usar cuando el paciente pregunta '¿cuándo es mi turno?' o quiere ver/cancelar un turno existente.",
      parameters: {
        type: "object",
        properties: {
          telefono: { type: "string", description: "Teléfono del paciente" },
        },
        required: ["telefono"],
      },
    },
  },
  execute: async (args) => {
    if (!args.telefono || !telefonoValido(args.telefono)) {
      return JSON.stringify({
        ok: false,
        error: "Teléfono inválido. Pedí el número de teléfono del paciente.",
      });
    }
    const paciente = await buscarPacientePorTelefono(args.telefono);
    if (!paciente) {
      return JSON.stringify({ ok: false, error: "No se encontró un paciente con ese teléfono." });
    }
    const turnos = await query<Turno>(
      "SELECT id, fecha, hora, motivo, estado FROM turnos WHERE paciente_id = $1 ORDER BY fecha, hora",
      [paciente.id]
    );
    return JSON.stringify({ ok: true, paciente: paciente.nombre, turnos });
  },
};

// --- Tool 5: cancelar un turno ---
const cancelarTurno: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "cancelar_turno",
      description:
        "Cancela un turno existente por su ID. IMPORTANTE: confirmá primero con el paciente cuál turno exactamente (las fechas/horas) y NO llames esta tool sin su confirmación explícita; pasá confirmado=true recién ahí. Si no tenés el ID, usá consultar_turnos_paciente.",
      parameters: {
        type: "object",
        properties: {
          turno_id: { type: "number", description: "ID del turno a cancelar" },
          confirmado: {
            type: "boolean",
            description: "true SOLO si el paciente confirmó explícitamente que quiere cancelar ese turno.",
          },
        },
        required: ["turno_id", "confirmado"],
      },
    },
  },
  execute: async (args) => {
    if (args.confirmado !== true) {
      return JSON.stringify({
        ok: false,
        error:
          "Falta la confirmación del paciente. Mostrale día, hora y motivo del turno y pedile que confirme la cancelación.",
      });
    }
    if (typeof args.turno_id !== "number") {
      return JSON.stringify({ ok: false, error: "Falta el ID del turno a cancelar." });
    }
    const turnos = await query<Turno>("SELECT * FROM turnos WHERE id = $1", [args.turno_id]);
    if (!turnos[0]) {
      return JSON.stringify({ ok: false, error: "No existe un turno con ese ID." });
    }
    await query("UPDATE turnos SET estado = 'cancelado' WHERE id = $1", [args.turno_id]);
    return JSON.stringify({ ok: true, mensaje: `Turno #${args.turno_id} cancelado.` });
  },
};

// --- Tool 6: consultar historial clínico básico ---
const consultarHistorial: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "consultar_historial",
      description:
        "Devuelve el historial de consultas anteriores de un paciente (diagnósticos y notas). Usar solo cuando el paciente identificado pide ver su propio historial. NUNCA compartir el historial de otro paciente.",
      parameters: {
        type: "object",
        properties: {
          telefono: { type: "string", description: "Teléfono del paciente" },
        },
        required: ["telefono"],
      },
    },
  },
  execute: async (args) => {
    if (!args.telefono || !telefonoValido(args.telefono)) {
      return JSON.stringify({
        ok: false,
        error: "Teléfono inválido. Pedí el número de teléfono del paciente.",
      });
    }
    const paciente = await buscarPacientePorTelefono(args.telefono);
    if (!paciente) {
      return JSON.stringify({ ok: false, error: "No se encontró un paciente con ese teléfono." });
    }
    const historial = await query(
      "SELECT fecha, diagnostico, notas FROM historial WHERE paciente_id = $1 ORDER BY fecha DESC",
      [paciente.id]
    );
    return JSON.stringify({ ok: true, paciente: paciente.nombre, historial });
  },
};

// --- Tool 7: escalar a humano ---
const escalarHumano: ToolHandler = {
  definition: {
    type: "function",
    function: {
      name: "escalar_a_humano",
      description:
        "Deriva la conversación a un humano del consultorio. Usar SIEMPRE que: el pedido no está cubierto por las otras tools, hay una urgencia médica, el paciente está molesto/reclama, o hay ambigüedad que no se puede resolver con una pregunta de aclaración.",
      parameters: {
        type: "object",
        properties: {
          motivo: { type: "string", description: "Motivo breve de la derivación" },
        },
        required: ["motivo"],
      },
    },
  },
  execute: (args) => {
    return JSON.stringify({
      ok: true,
      mensaje: `Conversación derivada a un miembro del staff. Motivo: ${args.motivo}`,
    });
  },
};

export const tools: ToolHandler[] = [
  consultarInfoNegocio,
  consultarDisponibilidad,
  crearTurno,
  consultarTurnosPaciente,
  cancelarTurno,
  consultarHistorial,
  escalarHumano,
];

export function getToolByName(name: string): ToolHandler | undefined {
  return tools.find((t) => t.definition.function.name === name);
}