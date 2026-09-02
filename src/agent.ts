import { client, MODEL_ID } from "./client";
import { SYSTEM_PROMPT } from "./config";
import { tools, getToolByName } from "./registry";
import { ChatMessage } from "./types";
import { log } from "./logger";

const MAX_ITERACIONES = 6; // corta el loop si el agente se cuelga en tool calls

// Historial por sesión, en memoria. Cada paciente/sesión tiene el suyo
// (ej. clave = número de WhatsApp). Algo a recordar en producción: este Map
// vive en el proceso, si se reinicia el server se pierde; persistirlo luego.
const sesiones = new Map<string, ChatMessage[]>();

function historialDe(sessionId: string): ChatMessage[] {
  let h = sesiones.get(sessionId);
  if (!h) {
    h = [{ role: "system", content: SYSTEM_PROMPT }];
    sesiones.set(sessionId, h);
  }
  return h;
}

export async function responderMensaje(
  mensajeUsuario: string,
  sessionId = "default"
): Promise<string> {
  const historial = historialDe(sessionId);
  historial.push({ role: "user", content: mensajeUsuario });

  for (let i = 0; i < MAX_ITERACIONES; i++) {
    const response = await client.chat.completions.create({
      model: MODEL_ID,
      messages: historial as any,
      tools: tools.map((t) => t.definition),
      tool_choice: "auto",
    });

    const choice = response.choices && response.choices[0];
    const msg = choice && choice.message;
    if (!choice || !msg) {
      log("RESPUESTA_VACIA", response);
      return "Disculpá, el servicio de respuestas está teniendo un problema. Intentá de nuevo en un momento.";
    }

    // Caso 1: el modelo respondió directamente sin usar tools -> fin del loop
    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      historial.push({ role: "assistant", content: msg.content || "" });
      log("RESPUESTA_FINAL", msg.content);
      return msg.content || "";
    }

    // Caso 2: el modelo pidió usar una o más tools
    historial.push({
      role: "assistant",
      content: msg.content || "",
      tool_calls: msg.tool_calls as any,
    });

    for (const toolCall of msg.tool_calls) {
      const nombre = toolCall.function.name;
      let args: Record<string, any> = {};
      try {
        args = JSON.parse(toolCall.function.arguments || "{}");
      } catch {
        log("ERROR_PARSEO_ARGS", toolCall.function.arguments);
      }

      log("TOOL_CALL", { nombre, args });

      const tool = getToolByName(nombre);
      let resultado: string;
      if (!tool) {
        resultado = JSON.stringify({ ok: false, error: `Tool desconocida: ${nombre}` });
      } else {
        try {
          resultado = await tool.execute(args);
        } catch (err) {
          resultado = JSON.stringify({ ok: false, error: `Fallo ejecutando ${nombre}: ${err}` });
        }
      }

      log("TOOL_RESULT", resultado);

      historial.push({
        role: "tool",
        tool_call_id: toolCall.id,
        name: nombre,
        content: resultado,
      });
    }
    // Vuelve a llamar al modelo con los resultados de las tools en el contexto
  }

  // Si se agotaron las iteraciones sin una respuesta final, escalamos por seguridad
  return "Disculpá, tuve un problema para resolver tu consulta. Te voy a derivar con una persona del consultorio.";
}

export function reiniciarConversacion(sessionId = "default") {
  const h = sesiones.get(sessionId);
  if (h) h.length = 1; // deja solo el system prompt
}
