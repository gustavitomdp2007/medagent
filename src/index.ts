import * as readline from "readline";
import { initDb } from "./db"; // asegura que las tablas existan al arrancar
import { responderMensaje } from "./agent";

console.log("🏥 MedAgent — agente de atención al consultorio (Ctrl+C para salir)");
console.log("Probá cosas como:");
console.log('  - "Hola, quiero saber los horarios de atención"');
console.log('  - "Quiero sacar un turno para el 2026-09-04, soy Juan Pérez, tel +5492235550101"');
console.log('  - "¿Cuándo tengo mi próximo turno? mi teléfono es +5492235550101"');
console.log('  - "Quiero ver mi historial, mi teléfono es +5492235550102"');
console.log('  - Antes de agendar o cancelar, el agente te va a pedir confirmación explícita.\n');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

// Sesión única para el CLI. Cuando se conecte un canal real (WhatsApp/web),
// cada usuario tendrá su propia sesión por teléfono o id de conversación.
const SESSION_CLI = "cli";

function preguntar() {
  rl.question("Vos: ", async (mensaje) => {
    if (!mensaje.trim()) return preguntar();
    const respuesta = await responderMensaje(mensaje, SESSION_CLI);
    console.log(`\nAgente: ${respuesta}\n`);
    preguntar();
  });
}

initDb()
  .then(() => preguntar())
  .catch((err) => {
    console.error("No pude conectarme a Postgres. ¿Está corriendo? (npm run db:create)", err);
    process.exit(1);
  });