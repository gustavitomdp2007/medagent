# MedAgent

Agente de atención al paciente para un consultorio médico: agenda turnos,
consulta disponibilidad, consulta y cancela turnos existentes, y muestra el
historial clínico básico del paciente. Construido con la misma arquitectura
de NetAgent (loop de tool-calling estilo ReAct) usando OpenCode.

## Estructura

```
src/
  types.ts     -> tipos compartidos (Paciente, Turno, ToolHandler, etc.)
  db.ts        -> conexión SQLite + creación de tablas (ruta configurable por env)
  seed.ts      -> datos de prueba (2 pacientes, turnos e historial)
  registry.ts  -> las 7 tools del agente (con validación de inputs y
                  confirmación en 2 pasos)
  config.ts    -> prompt del sistema (framework R.T.C.F.R.)
  client.ts    -> cliente OpenAI-compatible apuntando a OpenCode
  agent.ts     -> loop ReAct (llama al modelo, ejecuta tools, repite).
                  Historial por sesión (Map<sessionId, mensajes>)
  logger.ts    -> logs a consola y a archivo (medagent.log)
  index.ts     -> CLI para probar el agente por consola
test/
  registry.test.ts -> tests de las 7 tools (vitest, base en memoria)
```

## Cómo correrlo

1. Instalar dependencias:
   ```
   npm install
   ```

2. Configurar variables de entorno:
   ```
   cp .env.example .env
   ```
   Completar `OPENCODE_API_KEY` con tu key de OpenCode Go/Zen, y ajustar
   `MODEL_ID` según el modelo que quieras usar (ej. `opencode/minimax-m3`,
   `opencode/deepseek-v4-flash`).

3. Cargar datos de prueba:
   ```
   npm run seed
   ```
   Esto crea `medagent.db` con 2 pacientes de ejemplo:
   - Juan Pérez, tel +5492235550101, turno el 2026-09-02 10:00
   - María Gómez, tel +5492235550102, turno el 2026-09-03 15:30

4. Correr el agente:
   ```
   npm run dev
   ```

5. Correr los tests:
   ```
   npm test
   ```

> **Seguridad**: `npm run seed` borra la base y la rellena con datos de prueba.
> Nunca corras `seed` sobre datos reales de pacientes.

## Las 7 tools

| Tool | Qué hace |
|---|---|
| `consultar_info_negocio` | Horarios, dirección del consultorio |
| `consultar_disponibilidad` | Horarios libres en una fecha |
| `crear_turno` | Agenda un turno (crea el paciente si no existe) |
| `consultar_turnos_paciente` | Turnos pasados/futuros de un paciente |
| `cancelar_turno` | Cancela un turno por ID |
| `consultar_historial` | Historial clínico básico del paciente |
| `escalar_a_humano` | Deriva a una persona (urgencias, reclamos, casos no cubiertos) |

## Siguientes pasos para llevarlo a producción real

Ya hechos (Fase A, para demo segura):
- Historial por sesión (`Map<sessionId, mensajes>`) — listo para múltiples pacientes.
- Confirmación en 2 pasos forzada en `crear_turno`/`cancelar_turno`
  (`confirmado=true`), no solo sugerida por el prompt.
- Validación de fecha (`YYYY-MM-DD`), hora (bloques de 30 min 09:00–17:30) y
  teléfono (comparación robusta por dígitos).
- Logs a archivo (`medagent.log`) además de consola.
- Base configurable por env (`MEDAGENT_DB_PATH`) y tests con base en memoria.
- `.gitignore` + `.env.example` — la API key vive fuera del repo.

Pendiente para producción real:
- **Canal**: hoy es CLI. El siguiente paso natural es conectar esto a
  WhatsApp (vía API de WhatsApp Business o un proveedor como Twilio) o a un
  widget de chat web. El teléfono del paciente vendría automáticamente del
  canal, en vez de pedirlo por texto.
- **Persistencia de sesiones**: el `Map` de sesiones vive en el proceso; si el
  server se reinicia se pierde. Al conectar un canal, persistir por
  teléfono/sesión (una tabla o Redis).
- **Base de datos real**: SQLite está perfecto para el piloto. Para producción
  con un consultorio real, migrar a Postgres si van a correr esto en un
  servidor (no en tu máquina local).
- **Webhook/servidor + hosting**: levantar un endpoint (Express) y desplegar
  en un VPS o PaaS con HTTPS y `pm2`/`systemd`.
- **Logging/monitoreo**: los logs ya van a archivo; sumar rotación, y de ser
  necesario un servicio de auditoría y alertas.
- **Legal (salud)**: consentimiento y política de privacidad (Ley 25.326),
  backups automáticos y protocolo de urgencias antes de atender pacientes
  reales.
