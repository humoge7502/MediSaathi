/**
 * Review workflow UI e2e (Phase Five D): assignment, escalation + comments in
 * the review console, plus an axe scan with the new controls rendered and open.
 *
 * Runs in the main (dev-open) e2e suite against the production standalone build
 * on :3457. It creates one temporary clinician user in org_demo directly with
 * Prisma so the reviewer directory has somebody to assign to, and deletes that
 * user afterwards. No patient data is seeded here beyond the prescription the
 * test itself verifies through the UI.
 */
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { join } from "node:path";

const DB_URL = `file:${join(__dirname, "..", "db", "custom.db")}`;
const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });
const stamp = Date.now();
const reviewerEmail = `e2e.reviewer.${stamp}@example.invalid`;
let reviewerId = "";

test.beforeAll(async () => {
  await prisma.organization.upsert({
    where: { id: "org_demo" },
    update: {},
    create: { id: "org_demo", name: "Demo clinic" },
  });
  const user = await prisma.user.create({
    data: {
      organizationId: "org_demo",
      email: reviewerEmail,
      // Placeholder hash in the verifier's format; this fixture never logs in.
      passwordHash: "scrypt$32768$8$1$AA==$AA==",
      role: "clinician",
    },
    select: { id: true },
  });
  reviewerId = user.id;
});

test.afterAll(async () => {
  if (reviewerId) await prisma.user.deleteMany({ where: { id: reviewerId } });
  await prisma.$disconnect();
});

test("review console: assign a reviewer, escalate, comment, axe still passes, clear and unassign", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Launch the live product/i }).click();
  await expect(page.getByRole("heading", { name: "Vaidya workspace" })).toBeVisible();

  // An invented brand lands in the confirm queue (the same gate law the product
  // suite drives). Fakezol leaves the review console's open list once resolved;
  // this test only queues it and does not resolve it.
  await page.locator("#rx-text").fill("Fakezol 500 mg OD 5 days");
  await page.getByRole("button", { name: "Run verification" }).click();
  await expect(page.getByText("Confirmation needed", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText("Pharmacist review console")).toBeVisible();
  const row = page.locator(".vy-hairline-card").filter({ hasText: "Fakezol 500" }).first();
  await expect(row).toBeVisible();

  // Assignment: the reviewer directory loads asynchronously and includes the
  // temporary clinician created for this run.
  const select = row.getByLabel(/Assign field \d+ to a clinical reviewer/i);
  await expect(select).toBeVisible();
  await expect
    .poll(async () => await select.locator("option").allTextContents())
    .toContain(`${reviewerEmail} (clinician)`);
  await select.selectOption({ label: `${reviewerEmail} (clinician)` });
  await expect(page.getByText("Reviewer assigned.")).toBeVisible();

  const queueRes = await page.request.get("/api/queue");
  const queueJson = (await queueRes.json()) as {
    data: {
      open: {
        rawText: string;
        assignedToId: string | null;
        escalatedAt: string | null;
        escalatedById: string | null;
        escalationReason: string;
      }[];
    };
  };
  const mine = queueJson.data.open.find((o) => o.rawText.includes("Fakezol 500"));
  expect(mine?.assignedToId).toBe(reviewerId);

  // Escalation flag: a reason is required and the flag is visible in the queue
  // without changing the item's pending/blocking state.
  await row.getByLabel(/Escalation reason for field \d+/).fill("Needs senior pharmacist review.");
  await row.getByRole("button", { name: "Flag for escalation" }).click();
  await expect(page.getByText("Queue item flagged for escalation.")).toBeVisible();
  await expect(row.getByText("Needs senior pharmacist review.")).toBeVisible();
  const escalatedRes = await page.request.get("/api/queue");
  const escalatedJson = (await escalatedRes.json()) as typeof queueJson;
  const escalated = escalatedJson.data.open.find((o) => o.rawText.includes("Fakezol 500"));
  expect(escalated?.escalatedAt).not.toBeNull();
  expect(escalated?.escalationReason).toBe("Needs senior pharmacist review.");
  expect(escalated?.assignedToId).toBe(reviewerId);

  // Comments: open, see the empty state, add, and read back.
  await row.getByRole("button", { name: "Comments" }).click();
  await expect(row.getByText("No comments yet.")).toBeVisible();
  await row.getByLabel(/Comment on field \d+/).fill("Please confirm the strength before resolving.");
  await row.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Comment recorded.")).toBeVisible();
  await expect(row.getByText("Please confirm the strength before resolving.")).toBeVisible();

  // axe with the new controls on screen, the escalation flagged and the
  // comment panel open.
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) {
    console.log(
      "axe violations (review workflow):",
      JSON.stringify(
        serious.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 5).map((n) => n.target) })),
        null,
        2,
      ),
    );
  }
  expect(serious).toEqual([]);

  // Clear the escalation flag before unassigning; the item remains pending.
  await row.getByRole("button", { name: "Clear escalation" }).click();
  await expect(page.getByText("Escalation cleared.")).toBeVisible();
  await expect(row.getByText("Flagged for escalation:")).toHaveCount(0);

  // Unassign clears the assignment and announces it.
  await select.selectOption({ label: "Unassigned" });
  await expect(page.getByText("Assignment cleared.")).toBeVisible();
});
