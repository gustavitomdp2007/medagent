import "dotenv/config";
import OpenAI from "openai";

const baseURL = process.env.OPENCODE_BASE_URL || "https://opencode.ai/zen/v1";
const apiKey = process.env.OPENCODE_API_KEY;
export const MODEL_ID = process.env.MODEL_ID || "opencode/minimax-m3";

if (!apiKey) {
  console.warn(
    "⚠️  Falta OPENCODE_API_KEY en tu .env — copiá .env.example a .env y completalo."
  );
}

export const client = new OpenAI({
  baseURL,
  apiKey: apiKey || "missing-key",
});
