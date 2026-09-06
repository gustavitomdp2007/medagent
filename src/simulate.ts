import "dotenv/config";

// Cliente de prueba local del canal. Simula el mensaje que llegaría desde
// WhatsApp (o cualquier canal) a POST /webhook, sin necesidad de una cuenta
// de Meta/Twilio. Se usa junto con `npm run serve`.
//
// Uso:
//   npm run simulate "Hola, quiero sacar un turno"
//   npm run simulate -- --from 5492235550101 "¿cuándo tengo mi turno?"
//
// Por defecto el teléfono/sesión es "5492235550101" (el mismo de Juan Pérez).

const args = process.argv.slice(2);

let from = process.env.SIMULA_FROM || "5492235550101";
let message: string | undefined;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from") {
    from = args[i + 1];
    i++;
  } else {
    message = args[i];
  }
}

if (!message) {
  console.error(
    'Uso: npm run simulate "[mensaje]"  o  npm run simulate -- --from 5492235550101 "[mensaje]"'
  );
  process.exit(1);
}

const BASE_URL = process.env.WEBHOOK_URL || "http://localhost:3000";

async function main() {
  console.log(`📤 Enviando (${from}): ${message}`);
  const res = await fetch(`${BASE_URL}/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, message }),
  });
  const data = await res.json();
  console.log(`📥 HTTP ${res.status}`);
  if (res.ok) {
    console.log(`\nAgente (${data.from}):\n${data.respuesta}\n`);
  } else {
    console.error("Error:", JSON.stringify(data, null, 2));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("No pude conectar al server. ¿Está corriendo `npm run serve`?", err);
  process.exit(1);
});
