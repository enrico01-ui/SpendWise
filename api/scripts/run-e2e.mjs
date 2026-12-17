import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const apiDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = path.resolve(apiDirectory, "..");
const fixturePath = path.join(
  apiDirectory,
  "tests",
  "fixtures",
  "synthetic-receipt.png",
);
const projectName = `spendwise-e2e-${randomUUID().replaceAll("-", "").slice(0, 12)}`;
const composeArgs = [
  "compose",
  "--project-name",
  projectName,
  "--project-directory",
  repositoryRoot,
  "-f",
  path.join(repositoryRoot, "docker-compose.yml"),
  "-f",
  path.join(repositoryRoot, "docker-compose.test.yml"),
];

const availablePort = async () => {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Unable to select a local test port");
  }
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
};

const waitForHttp = async (url, label) => {
  const deadline = Date.now() + 60_000;
  let lastError = "no response";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      await response.arrayBuffer();
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${label} did not become ready: ${lastError}`);
};

const runCompose = (args, environment) => {
  const result = spawnSync("docker", [...composeArgs, ...args], {
    cwd: repositoryRoot,
    env: environment,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`docker compose ${args[0]} exited with ${result.status}`);
  }
};

const printContainerLogs = (environment) => {
  console.error("\n--- E2E Compose container logs ---");
  const result = spawnSync(
    "docker",
    [
      ...composeArgs,
      "logs",
      "--no-color",
      "--timestamps",
      "db",
      "ocr",
      "api",
    ],
    { cwd: repositoryRoot, env: environment, stdio: "inherit" },
  );
  if (result.error) console.error(result.error);
};

const main = async () => {
  if (!existsSync(fixturePath)) {
    throw new Error(
      "Synthetic fixture is missing; generate it with python scripts/generate-e2e-fixture.py",
    );
  }

  const [apiPort, databasePort, ocrPort] = await Promise.all([
    availablePort(),
    availablePort(),
    availablePort(),
  ]);
  const composeEnvironment = {
    ...process.env,
    POSTGRES_USER: "spendwise_e2e",
    POSTGRES_PASSWORD: "spendwise_e2e",
    POSTGRES_DB: "spendwise_e2e",
    DATABASE_URL:
      "postgresql://spendwise_e2e:spendwise_e2e@db:5432/spendwise_e2e?schema=public",
    JWT_SECRET: "spendwise-e2e-jwt-secret-for-tests-only",
    API_HOST_PORT: String(apiPort),
    E2E_DB_HOST_PORT: String(databasePort),
    E2E_OCR_HOST_PORT: String(ocrPort),
  };
  const testEnvironment = {
    ...composeEnvironment,
    NODE_ENV: "test",
    DATABASE_URL: `postgresql://spendwise_e2e:spendwise_e2e@127.0.0.1:${databasePort}/spendwise_e2e?schema=public`,
    E2E_API_URL: `http://127.0.0.1:${apiPort}`,
    E2E_OCR_URL: `http://127.0.0.1:${ocrPort}`,
    E2E_COMPOSE_PROJECT: projectName,
  };
  let failed = false;

  try {
    console.log(`Starting isolated E2E project ${projectName}`);
    runCompose(
      ["up", "--detach", "--build", "db", "ocr", "api"],
      composeEnvironment,
    );
    console.log("Waiting for API and OCR readiness");
    await waitForHttp(`http://127.0.0.1:${apiPort}/health/ready`, "API");
    await waitForHttp(`http://127.0.0.1:${ocrPort}/health`, "OCR service");

    console.log("Running Vitest E2E flows");
    const vitestPath = path.join(
      apiDirectory,
      "node_modules",
      "vitest",
      "vitest.mjs",
    );
    const result = spawnSync(
      process.execPath,
      [vitestPath, "run", "--config", "vitest.e2e.config.ts"],
      { cwd: apiDirectory, env: testEnvironment, stdio: "inherit" },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`E2E Vitest exited with ${result.status}`);
    }
  } catch (error) {
    failed = true;
    console.error("E2E run failed:", error);
    printContainerLogs(composeEnvironment);
  } finally {
    try {
      console.log("Removing the isolated E2E project");
      runCompose(["down", "--volumes", "--remove-orphans"], composeEnvironment);
    } catch (error) {
      failed = true;
      console.error("Unable to remove the isolated E2E Compose project:", error);
    }
  }

  if (failed) process.exitCode = 1;
};

await main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
