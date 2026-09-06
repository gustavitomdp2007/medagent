# MedAgent

Agente de atención al paciente para un consultorio médico: agenda turnos,
consulta disponibilidad, consulta y cancela turnos existentes, y muestra el
historial clínico básico del paciente. Construido con la misma arquitectura
de NetAgent (loop de tool-calling estilo ReAct) usando OpenCode.

## Estructura

```
src/
  types.ts     -> tipos compartidos (Paciente, Turno, ToolHandler, etc.)
  db.ts        -> conexión SQLite + creación de tablas, persistencia de sesiones
                   (ruta configurable por env)
  seed.ts      -> datos de prueba (2 pacientes, turnos e historial)
  registry.ts  -> las 7 tools del agente (con validación de inputs y
                   confirmación en 2 pasos)
  config.ts    -> prompt del sistema (framework R.T.C.F.R.)
  client.ts    -> cliente OpenAI-compatible apuntando a OpenCode
  agent.ts     -> loop ReAct (llama al modelo, ejecuta tools, repite).
                   Historial por sesión persistido en SQLite (tabla `sesiones`)
  logger.ts    -> logs a consola y a archivo (medagent.log)
  server.ts    -> servidor Express con webhook HTTP (POST /webhook, GET /health,
                   POST /reset). Escucha solo al correr `npm run serve`.
  index.ts     -> CLI para probar el agente por consola
  simulate.ts  -> cliente de prueba local del canal (simula un mensaje de
                   WhatsApp entrante a /webhook)
test/
  registry.test.ts  -> tests de las 7 tools (vitest, base en memoria)
  sessions.test.ts  -> tests de persistencia de sesiones en SQLite
  server.test.ts    -> tests del webhook HTTP (supertest, mock del agente)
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
   npm run dev          # CLI interactivo por consola
   npm run serve        # servidor webhook HTTP en localhost:3000
   ```

5. Probar el canal (servidor webhook levantado):
   ```
   npm run simulate "Hola, quiero sacar un turno"
   npm run simulate -- --from 5492235550102 "¿Cuándo es mi próximo turno?"
   ```

6. Correr los tests:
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
- Historial por sesión (persistido en SQLite, tabla `sesiones`) — listo para múltiples pacientes y sobrevive reinicios del proceso.
- Confirmación en 2 pasos forzada en `crear_turno`/`cancelar_turno`
  (`confirmado=true`), no solo sugerida por el prompt.
- Validación de fecha (`YYYY-MM-DD`), hora (bloques de 30 min 09:00–17:30) y
  teléfono (comparación robusta por dígitos).
- Logs a archivo (`medagent.log`) además de consola.
- Base configurable por env (`MEDAGENT_DB_PATH`) y tests con base en memoria.
- `.gitignore` + `.env.example` — la API key vive fuera del repo.

Ya hechos (Fase B, canal HTTP):
- Servidor webhook Express con `POST /webhook`, `GET /health` y `POST /reset`.
- Persistencia de sesiones en SQLite (tabla `sesiones`): el historial de
  conversaciones sobrevive reinicios del proceso.
- Script de prueba local del canal (`npm run simulate`) que simula un
  mensaje de WhatsApp entrante al webhook.
- Tests de persistencia y del servidor HTTP (supertest).
- CI con tests y build.

Pendiente para producción real:
- **Canal WhatsApp real**: conectar el webhook a WhatsApp vía API de WhatsApp
  Business (Meta) o un proveedor como Twilio, para que los mensajes lleguen
  desde un número de WhatsApp verificado y las respuestas se entreguen por
  ese canal. El teléfono del paciente ya llegaría automáticamente del canal.
- **Base de datos real**: SQLite está perfecto para el piloto. Para producción
  con un consultorio real, migrar a Postgres si van a correr esto en un
  servidor (no en tu máquina local).
- **Hosting con HTTPS**: desplegar el webhook en un VPS o PaaS con HTTPS y
  `pm2`/`systemd`. Actualmente solo funciona en localhost.
- **Logging/monitoreo**: los logs ya van a archivo; sumar rotación, y de ser
  necesario un servicio de auditoría y alertas.
- **Legal (salud)**: consentimiento y política de privacidad (Ley 25.326),
  backups automáticos y protocolo de urgencias antes de atender pacientes
  reales.
