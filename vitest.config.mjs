import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["test/setup.ts"],
    include: ["test/**/*.test.ts"],
    // Los tests usan una base Postgres dedicada (nunca la de desarrollo).
    // En CI se setea MEDAGENT_DATABASE_URL y se respeta.
    env: {
      MEDAGENT_DATABASE_URL:
        process.env.MEDAGENT_DATABASE_URL ||
        "postgres://postgres:postgres@localhost:5432/medagent_test",
    },
  },
});