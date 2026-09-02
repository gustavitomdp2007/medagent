// Base en memoria aislada para los tests (nada toca medagent.db real).
process.env.MEDAGENT_DB_PATH = ":memory:";