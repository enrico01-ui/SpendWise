import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { prisma } from "../../src/database/prisma.js";

const apiUrl = process.env.E2E_API_URL;
const ocrUrl = process.env.E2E_OCR_URL;
const composeProject = process.env.E2E_COMPOSE_PROJECT;
if (!apiUrl || !ocrUrl || !composeProject) {
  throw new Error("E2E_API_URL, E2E_OCR_URL, and E2E_COMPOSE_PROJECT are required");
}

const apiPath = (path: string) => `/api/v1${path}`;
const fixturePath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/synthetic-receipt.png",
);
const apiRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const composeArguments = [
  "compose",
  "--project-name",
  composeProject,
  "--project-directory",
  apiRoot,
  "-f",
  path.join(apiRoot, "docker-compose.yml"),
  "-f",
  path.join(apiRoot, "docker-compose.test.yml"),
];

const tokenResponseSchema = z.object({ accessToken: z.string().min(1) });
const uploadResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.literal("UPLOADED"),
});
const receiptResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.enum([
    "UPLOADED",
    "PROCESSING",
    "NEEDS_REVIEW",
    "CONFIRMED",
    "FAILED",
  ]),
  processingAttempts: z.number().int(),
  lastError: z.string().nullable(),
  duplicateOfId: z.string().uuid().nullable(),
  duplicateOf: z
    .object({
      id: z.string().uuid(),
      reason: z.enum(["image", "fields"]),
    })
    .nullable(),
});
const summaryResponseSchema = z.object({
  month: z.string(),
  totalAmount: z.number(),
  receiptCount: z.number(),
});
const confirmationResponseSchema = z.object({
  status: z.literal("CONFIRMED"),
});

type TestUser = {
  agent: ReturnType<typeof request.agent>;
  token: string;
};

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const clearDatabase = async () => {
  await prisma.$transaction(async (transaction) => {
    await transaction.budget.deleteMany();
    await transaction.receiptItem.deleteMany();
    await transaction.ocrRun.deleteMany();
    await transaction.correction.deleteMany();
    await transaction.receipt.deleteMany();
    await transaction.category.deleteMany({
      where: { userId: { not: null } },
    });
    await transaction.user.deleteMany();
  });
};

const registerAndLogin = async (label: string): Promise<TestUser> => {
  const userAgent = request.agent(apiUrl);
  const email = `e2e-${label}-${randomUUID()}@example.test`;
  const password = "e2e-test-password";

  const registration = await userAgent.post(apiPath("/auth/register")).send({
    email,
    password,
    name: `E2E ${label}`,
  });
  expect(registration.status).toBe(201);

  const login = await userAgent
    .post(apiPath("/auth/login"))
    .send({ email, password });
  expect(login.status).toBe(200);
  expect(login.headers["set-cookie"]).toBeDefined();
  return {
    agent: userAgent,
    token: tokenResponseSchema.parse(login.body).accessToken,
  };
};

const bearer = (user: TestUser, path: string) =>
  user.agent.get(apiPath(path)).set("Authorization", `Bearer ${user.token}`);

const uploadFixture = async (user: TestUser): Promise<string> => {
  const response = await user.agent
    .post(apiPath("/receipts"))
    .set("Authorization", `Bearer ${user.token}`)
    .attach("file", fixturePath, { contentType: "image/png" });
  expect(response.status).toBe(202);
  return uploadResponseSchema.parse(response.body).id;
};

const waitForReceiptStatus = async (
  user: TestUser,
  receiptId: string,
  expected: "NEEDS_REVIEW" | "FAILED",
) => {
  const deadline = Date.now() + 60_000;
  let lastReceipt: z.infer<typeof receiptResponseSchema> | undefined;

  while (Date.now() < deadline) {
    const response = await bearer(user, `/receipts/${receiptId}`);
    expect(response.status).toBe(200);
    lastReceipt = receiptResponseSchema.parse(response.body);
    if (lastReceipt.status === expected) return lastReceipt;
    if (lastReceipt.status === "FAILED" && expected !== "FAILED") {
      throw new Error(`Receipt failed before review: ${lastReceipt.lastError}`);
    }
    await wait(250);
  }

  throw new Error(
    `Receipt ${receiptId} did not reach ${expected} within 60 seconds; last status: ${lastReceipt?.status ?? "unknown"}`,
  );
};

const stopOrStartOcr = (action: "start" | "stop") => {
  execFileSync(
    "docker",
    [...composeArguments, action, "ocr"],
    { cwd: apiRoot, stdio: "inherit" },
  );
};

const waitForOcr = async () => {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${ocrUrl}/health`, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) return;
    } catch {
      // The service is expected to be unavailable briefly after being started.
    }
    await wait(250);
  }
  throw new Error("OCR service did not become healthy after restart");
};

beforeEach(clearDatabase);
afterEach(clearDatabase);
afterAll(async () => {
  await prisma.$disconnect();
});

describe("main receipt flow against Docker services", () => {
  it("reviews, confirms, reports analytics, and flags the same image as a duplicate", async () => {
    const user = await registerAndLogin("flow");
    const receiptId = await uploadFixture(user);
    await waitForReceiptStatus(user, receiptId, "NEEDS_REVIEW");

    const purchaseDate = new Date();
    purchaseDate.setUTCDate(1);
    purchaseDate.setUTCMonth(purchaseDate.getUTCMonth() - 1);
    const dateOnly = purchaseDate.toISOString().slice(0, 10);
    const month = dateOnly.slice(0, 7);
    const correction = await user.agent
      .patch(apiPath(`/receipts/${receiptId}`))
      .set("Authorization", `Bearer ${user.token}`)
      .send({
        merchantName: "SPENDWISE E2E MARKET",
        purchaseDate: dateOnly,
        totalAmount: 15_000,
      });
    expect(correction.status).toBe(200);

    const items = await user.agent
      .put(apiPath(`/receipts/${receiptId}/items`))
      .set("Authorization", `Bearer ${user.token}`)
      .send({
        items: [
          {
            name: "Synthetic coffee",
            qty: 1,
            unitPrice: 15_000,
            lineTotal: 15_000,
          },
        ],
      });
    expect(items.status).toBe(200);

    const confirmation = await user.agent
      .post(apiPath(`/receipts/${receiptId}/confirm`))
      .set("Authorization", `Bearer ${user.token}`);
    expect(confirmation.status).toBe(200);
    expect(confirmationResponseSchema.parse(confirmation.body).status).toBe(
      "CONFIRMED",
    );

    const summaryResponse = await bearer(
      user,
      `/analytics/summary?month=${month}`,
    );
    expect(summaryResponse.status).toBe(200);
    expect(summaryResponse.body).toMatchObject({
      totalAmount: 15_000,
      receiptCount: 1,
    });
    expect(summaryResponseSchema.parse(summaryResponse.body).month).toBe(month);

    const duplicateId = await uploadFixture(user);
    const duplicate = await waitForReceiptStatus(user, duplicateId, "NEEDS_REVIEW");
    expect(duplicate.duplicateOfId).toBe(receiptId);
    expect(duplicate.duplicateOf).toMatchObject({
      id: receiptId,
      reason: "image",
    });
  });

  it("marks a receipt FAILED after retries while the OCR service is stopped", async () => {
    const user = await registerAndLogin("ocr-failure");
    stopOrStartOcr("stop");

    try {
      const receiptId = await uploadFixture(user);
      const failedReceipt = await waitForReceiptStatus(
        user,
        receiptId,
        "FAILED",
      );
      expect(failedReceipt.processingAttempts).toBe(3);
      expect(failedReceipt.lastError).toBeTruthy();
    } finally {
      stopOrStartOcr("start");
      await waitForOcr();
    }
  });

  it("prevents another user from reading or confirming the receipt", async () => {
    const owner = await registerAndLogin("owner");
    const otherUser = await registerAndLogin("other");
    const receiptId = await uploadFixture(owner);
    await waitForReceiptStatus(owner, receiptId, "NEEDS_REVIEW");

    const readAttempt = await bearer(otherUser, `/receipts/${receiptId}`);
    const confirmAttempt = await otherUser.agent
      .post(apiPath(`/receipts/${receiptId}/confirm`))
      .set("Authorization", `Bearer ${otherUser.token}`);

    expect(readAttempt.status).toBe(404);
    expect(confirmAttempt.status).toBe(404);
  });
});
