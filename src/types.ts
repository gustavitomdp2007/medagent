// Tipos compartidos por todo el agente

export interface Paciente {
  id: number;
  nombre: string;
  telefono: string;
  dni?: string;
}

export interface Turno {
  id: number;
  paciente_id: number;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:MM
  motivo: string;
  estado: "confirmado" | "cancelado" | "atendido";
}

export interface HistorialItem {
  id: number;
  paciente_id: number;
  fecha: string;
  diagnostico: string;
  notas: string;
}

// --- Definición de tools estilo OpenAI function-calling ---
export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required: string[];
    };
  };
}

// Cada tool implementa esta interfaz: recibe args ya parseados y devuelve
// un resultado en texto plano (lo que el modelo va a leer como observación).
export interface ToolHandler {
  definition: ToolDefinition;
  execute: (args: Record<string, any>) => Promise<string> | string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  name?: string;
  tool_calls?: {
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }[];
}
