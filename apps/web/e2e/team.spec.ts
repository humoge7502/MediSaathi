/**
 * Team panel e2e (Phase Five A/B staff invitations UI).
 *
 * Runs in the main (dev-open) e2e suite against the production standalone build
 * on :3457. Drives the Team tab: create an invitation for a unique email, see
 * the one-time link, run axe with the new panel visible, check the invitation
 * row shows pending, then revoke it and see the status update. Removes its own
 * invitation row with Prisma in afterAll.
 */
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { join } from "node:path";

const DB_URL = `file:${join(__dirname, "..", "db", "custom.db")}`;
const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });
const stamp = Date.now();
const email = `e2e.team.${stamp}@example.invalid`;
const reviewerEmail = `e2e.workload.${stamp}@example.invalid`;
const branchName = `e2e.branch.${stamp}`;
let reviewerId = "";
let branchId = "";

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
      passwordHash: "scrypt$32768$8$1$AA==$AA==",
      role: "clinician",
    },
    select: { id: true },
  });
  reviewerId = user.id;
  const branch = await prisma.branch.create({
    data: { organizationId: "org_demo", name: branchName },
    select: { id: true },
  });
  branchId = branch.id;
});

test.afterAll(async () => {
  await prisma.staffInvitation.deleteMany({ where: { email } });
  if (reviewerId) await prisma.user.deleteMany({ where: { id: reviewerId } });
  if (branchId) await prisma.branch.deleteMany({ where: { id: branchId } });
  await prisma.$disconnect();
});

test("team panel: create an invitation, see the one-time link, axe passes, revoke", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Launch the live product/i }).click();
  await expect(page.getByRole("heading", { name: "Vaidya workspace" })).toBeVisible();

  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(page.getByText("Invite colleagues to this organisation.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audit activity" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download audit export" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI failure log" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Billing overview" })).toBeVisible();
  await expect(page.getByText(/Payment collection: disabled/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Branches" })).toBeVisible();
  // P8-2: getting-started checklist card (derived from org row counts).
  await expect(page.getByRole("heading", { name: "Getting started" })).toBeVisible();
  await expect(page.getByText(/\d+ of 5 steps done/)).toBeVisible();
  // The branch name now also appears as an <option> in each staff branch select;
  // `.first()` keeps the row assertion unambiguous.
  await expect(page.getByText(branchName).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add branch" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reviewer workload" })).toBeVisible();
  await expect(page.getByText(/admin-only operational counts by clinical reviewer/)).toBeVisible();
  const workloadRes = await page.request.get("/api/analytics/reviewers?days=30");
  expect(workloadRes.status()).toBe(200);
  const workloadJson = (await workloadRes.json()) as {
    ok: boolean;
    data?: { workload: { organizationId: string; reviewers: unknown[] } };
  };
  expect(workloadJson.ok).toBe(true);
  expect(workloadJson.data!.workload.organizationId).toBe("org_demo");
  expect(Array.isArray(workloadJson.data!.workload.reviewers)).toBe(true);
  const workloadTable = page.getByRole("table", { name: "Reviewer workload counts" });
  await expect(workloadTable).toBeVisible();
  await expect(workloadTable.getByRole("columnheader", { name: "Median turnaround" })).toBeVisible();
  await expect(workloadTable.getByText(reviewerEmail)).toBeVisible();
  await expect(page.getByRole("link", { name: "Download reviewer CSV" })).toBeVisible();
  const reviewerCsvRes = await page.request.get("/api/analytics/reviewers/export?days=30");
  expect(reviewerCsvRes.status()).toBe(200);
  expect(reviewerCsvRes.headers()["content-type"]).toContain("text/csv");
  expect(await reviewerCsvRes.text()).toContain("section,metric,key,value");

  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Role", { exact: true }).selectOption("clinician");
  await page.getByRole("button", { name: "Create invitation" }).click();
  await expect(
    page.getByText("Invitation created. The one-time link is shown below — it cannot be shown again."),
  ).toBeVisible();

  const linkInput = page.getByLabel("One-time invitation link");
  await expect(linkInput).toBeVisible();
  const link = await linkInput.inputValue();
  expect(link).toMatch(/^http:\/\/localhost:3457\/invite\/[A-Za-z0-9_-]{32,}$/);

  const row = page.locator("li.vy-hairline-card").filter({ hasText: email }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText("pending");

  // axe with the panel and the one-time link visible.
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) {
    console.log(
      "axe violations (team panel):",
      JSON.stringify(
        serious.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 5).map((n) => n.target) })),
        null,
        2,
      ),
    );
  }
  expect(serious).toEqual([]);

  await row.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Invitation revoked.")).toBeVisible();
  await expect(row).toContainText("revoked");

  // The reset-issuance UI exists and calls the admin route. The dev-open demo
  // has no real authenticated account, so the service's fail-closed 401 is the
  // expected answer here; the real authenticated flow is covered in e2e-auth.
  await expect(page.getByRole("heading", { name: "Password reset" })).toBeVisible();
  await page.getByLabel("Reset email").fill("colleague@example.invalid");
  await page.getByRole("button", { name: "Issue reset link" }).click();
  await expect(page.getByText("Authentication required for this action")).toBeVisible();
});
