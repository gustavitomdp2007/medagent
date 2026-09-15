import { client, MODEL_ID } from "./client";
import { SYSTEM_PROMPT } from "./config";
import { tools, getToolByName } from "./registry";
import { ChatMessage } from "./types";
import { log } from "./logger";
import { cargarSesion, guardarSesion } from "./db";

const MAX_ITERACIONES = 6; // corta el loop si el agente se cuelga en tool calls

// Historial por sesión, persistido en Postgres (tabla `sesiones`). Cada
// paciente/sesión tiene el suyo (ej. clave = número de WhatsApp). Así el
// historial sobrevive a reinicios del proceso a diferencia del Map en memoria.

async function historialDe(sessionId: string): Promise<ChatMessage[]> {
  let h = await cargarSesion(sessionId);
  if (!h || !Array.isArray(h) || h.length === 0) {
    h = [{ role: "system", content: SYSTEM_PROMPT }];
  }
  return h;
}

export async function responderMensaje(
  mensajeUsuario: string,
  sessionId = "default"
): Promise<string> {
  const historial = await historialDe(sessionId);
  historial.push({ role: "user", content: mensajeUsuario });
  await guardarSesion(sessionId, historial);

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
      await guardarSesion(sessionId, historial);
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
    // El historial queda persistido tras procesar los resultados de las tools,
    // así una caída del proceso no pierde lo avanzado de esta conversación.
    await guardarSesion(sessionId, historial);
    // Vuelve a llamar al modelo con los resultados de las tools en el contexto
  }

  // Si se agotaron las iteraciones sin una respuesta final, escalamos por seguridad
  return "Disculpá, tuve un problema para resolver tu consulta. Te voy a derivar con una persona del consultorio.";
}

export async function reiniciarConversacion(sessionId = "default") {
  // Deja solo el system prompt: el historial vuelve a empezar limpio
  const h: ChatMessage[] = [{ role: "system", content: SYSTEM_PROMPT }];
  await guardarSesion(sessionId, h);
}