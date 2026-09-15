# MedAgent

Agente de atención al paciente para un consultorio médico: agenda turnos,
consulta disponibilidad, consulta y cancela turnos existentes, y muestra el
historial clínico básico del paciente. Construido con la misma arquitectura
de NetAgent (loop de tool-calling estilo ReAct) usando OpenCode.

## Estructura

```
src/
  types.ts     -> tipos compartidos (Paciente, Turno, ToolHandler, etc.)
  db.ts        -> conexión PostgreSQL (Pool de `pg`) + schema + persistencia de
                   sesiones. Conexión configurable por env, helpers async
                   (initDb/query/cargarSesion/guardarSesion/borrarSesion)
  createdb.ts  -> crea la base si no existe (`npm run db:create`)
  migrate.ts   -> aplica el schema idempotente (`npm run db:migrate`)
  seed.ts      -> datos de prueba (2 pacientes, turnos e historial)
  registry.ts  -> las 7 tools del agente (con validación de inputs y
                   confirmación en 2 pasos)
  config.ts    -> prompt del sistema (framework R.T.C.F.R.)
  client.ts    -> cliente OpenAI-compatible apuntando a OpenCode
  agent.ts     -> loop ReAct (llama al modelo, ejecuta tools, repite).
                   Historial por sesión persistido en Postgres (tabla `sesiones`)
  logger.ts    -> logs a consola y a archivo (medagent.log)
  server.ts    -> servidor Express con webhook HTTP (POST /webhook, GET /health,
                   POST /reset). Escucha solo al correr `npm run serve`.
  index.ts     -> CLI para probar el agente por consola
  simulate.ts  -> cliente de prueba local del canal (simula un mensaje de
                   WhatsApp entrante a /webhook)
test/
  registry.test.ts  -> tests de las 7 tools (vitest, base medagent_test)
  sessions.test.ts  -> tests de persistencia de sesiones en Postgres
  server.test.ts    -> tests del webhook HTTP (supertest, mock del agente)
docker-compose.yml  -> Postgres local para desarrollo (npm run db:create)
```

## Cómo correrlo

1. Instalar dependencias:
   ```
   npm install
   ```

2. Levantar Postgres (con Docker si lo tenés; sino, apuntá la URL a tu Postgres):
   ```
   docker compose up -d
   ```

3. Configurar variables de entorno:
   ```
   cp .env.example .env
   ```
   Completar `OPENCODE_API_KEY` con tu key de OpenCode Go/Zen, y ajustar
   `MODEL_ID` según el modelo que quieras usar (ej. `opencode/minimax-m3`,
   `opencode/deepseek-v4-flash`). `MEDAGENT_DATABASE_URL` ya apunta al
   Postgres de docker-compose por defecto.

4. Crear la base y cargar datos de prueba:
   ```
   npm run db:create
   npm run seed
   ```
   Esto crea la base `medagent` con tablas `pacientes`, `turnos`, `historial`
   y `sesiones`, y carga 2 pacientes de ejemplo:
   - Juan Pérez, tel +5492235550101, turno el 2026-09-02 10:00
   - María Gómez, tel +5492235550102, turno el 2026-09-03 15:30

5. Correr el agente:
   ```
   npm run dev          # CLI interactivo por consola
   npm run serve        # servidor webhook HTTP en localhost:3000
   ```

6. Probar el canal (servidor webhook levantado):
   ```
   npm run simulate "Hola, quiero sacar un turno"
   npm run simulate -- --from 5492235550102 "¿Cuándo es mi próximo turno?"
   ```

7. Correr los tests (necesitan la base de test medagent_test):
   ```
   npm run db:create -- medagent_test   # primera vez
   npm test
   ```

> **Seguridad**: `npm run seed` borra la base y la rellena con datos de prueba.
> Nunca corras `seed` sobre datos reales de pacientes.
> Los tests usan una base dedicada (`medagent_test`), nunca la de desarrollo.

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
- Historial por sesión (persistido, tabla `sesiones`) — listo para múltiples pacientes y sobrevive reinicios del proceso.
- Confirmación en 2 pasos forzada en `crear_turno`/`cancelar_turno`
  (`confirmado=true`), no solo sugerida por el prompt.
- Validación de fecha (`YYYY-MM-DD`), hora (bloques de 30 min 09:00–17:30) y
  teléfono (comparación robusta por dígitos).
- Logs a archivo (`medagent.log`) además de consola.
- Base configurable por env y tests con base propia (aislada de la de dev).
- `.gitignore` + `.env.example` — la API key vive fuera del repo.

Ya hechos (Fase B, canal HTTP):
- Servidor webhook Express con `POST /webhook`, `GET /health` y `POST /reset`.
- Persistencia de sesiones: el historial de conversaciones sobrevive reinicios
  del proceso.
- Script de prueba local del canal (`npm run simulate`) que simula un
  mensaje de WhatsApp entrante al webhook.
- Tests de persistencia y del servidor HTTP (supertest).
- CI con tests y build.

Ya hechos (Fase C, base de datos de producción):
- Migrado de SQLite a PostgreSQL (`pg` + Pool). Conexión por
  `MEDAGENT_DATABASE_URL`, schema idempotente (`npm run db:migrate`),
  helper `db:create` y `docker-compose.yml` para el Postgres local.
- Tools y sesiones ahora async (pg es async por naturaleza).
- Base de tests dedicada (`medagent_test`) para no tocar los datos reales, y
  servicio PostgreSQL en el CI.

Pendiente para producción real:
- **Canal WhatsApp real**: conectar el webhook a WhatsApp vía API de WhatsApp
  Business (Meta) o un proveedor como Twilio, para que los mensajes lleguen
  desde un número de WhatsApp verificado y las respuestas se entreguen por
  ese canal. El teléfono del paciente ya llegaría automáticamente del canal.
- **Hosting con HTTPS**: desplegar el webhook en un VPS o PaaS con HTTPS y
  `pm2`/`systemd`. Actualmente solo funciona en localhost.
- **Logging/monitoreo**: los logs ya van a archivo; sumar rotación, y de ser
  necesario un servicio de auditoría y alertas.
- **Legal (salud)**: consentimiento y política de privacidad (Ley 25.326),
  backups automáticos y protocolo de urgencias antes de atender pacientes
  reales.
