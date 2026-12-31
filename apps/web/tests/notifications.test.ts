/**
 * Caregiver notification outbox with consent gate (P5-31).
 *
 * Pins: the gate's decision — suppressed/no_granted_consent, ready only when
 * the LATEST caregiver_sharing consent is granted, suppressed/no_active_caregiver
 * when there is no active link; delivered/deliveryEnabled always false; audit
 * rows carry ids/status only (no caregiver name); validation; org scope; routes.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-notif-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const notif = await import("@/lib/notifications");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_notif_a";
const ORG_B = "org_notif_b";

let clinicianA: { id: string };
let viewerA: { id: string };
let clinicianB: { id: string };
let patientA: { id: string };
let patientNoLinks: { id: string };
let patientB: { id: string };
let activeLinkId: string;
let revokedLinkId: string;
let R: Principal;
let V: Principal;
let FR: Principal;

async function cleanup() {
  const orgs = [ORG_A, ORG_B];
  await db.notificationOutbox.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.consentRecord.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.auditLog.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.caregiverLink.deleteMany({ where: { patient: { organizationId: { in: orgs } } } });
  await db.patient.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.user.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.organization.deleteMany({ where: { id: { in: orgs } } });
}

async function recordConsent(patientId: string, status: "granted" | "withdrawn", orgId = ORG_A) {
  return db.consentRecord.create({
    data: {
      organizationId: orgId,
      patientId,
      type: "caregiver_sharing",
      status,
      policyVersion: "test-policy-v1",
      note: "",
    },
    select: { id: true },
  });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Notif org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Notif org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "nf.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  viewerA = await db.user.create({
    data: { organizationId: ORG_A, email: "nf.viewer.a@example.invalid", passwordHash: "x", role: "viewer" },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "nf.clin.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "Notif patient A", ageYears: 50, sex: "female", contexts: "" },
    select: { id: true },
  });
  patientNoLinks = await db.patient.create({
    data: { organizationId: ORG_A, name: "Notif patient no links", ageYears: 30, sex: "male", contexts: "" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "Notif patient B", ageYears: 60, sex: "male", contexts: "" },
    select: { id: true },
  });
  const revoked = await db.caregiverLink.create({
    data: { patientId: patientA.id, caregiverName: "Old Caregiver", code: "REVOKEDCODE0000000000000001", revokedAt: new Date() },
    select: { id: true },
  });
  revokedLinkId = revoked.id;
  const active = await db.caregiverLink.create({
    data: { patientId: patientA.id, caregiverName: "Asha", relation: "daughter", code: "ACTIVECODE00000000000000001" },
    select: { id: true },
  });
  activeLinkId = active.id;
  R = principal(clinicianA.id, "clinician", ORG_A);
  V = principal(viewerA.id, "viewer", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("caregiver notification outbox + consent gate", () => {
  test("no granted consent → suppressed no_granted_consent; nothing is delivered; audit ids only", async () => {
    const { notification, delivered, deliveryEnabled } = await notif.enqueueCaregiverNotification(R, {
      patientId: patientA.id,
    });
    expect(delivered).toBe(false);
    expect(deliveryEnabled).toBe(false);
    expect(notification.status).toBe("suppressed");
    expect(notification.reason).toBe("no_granted_consent");
    expect(notification.kind).toBe("follow_up_due");
    expect(notification.caregiverLinkId).toBe(activeLinkId);
    expect(notification.caregiverName).toBe("Asha");
    expect(notification.consentRecordId).toBeNull();
    expect(notification.createdByRole).toBe("clinician");

    const auditRow = await db.auditLog.findFirst({
      where: { action: "notification.outbox_recorded", organizationId: ORG_A },
    });
    expect(auditRow?.actorId).toBe(clinicianA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      notificationId: notification.id,
      patientId: patientA.id,
      kind: "follow_up_due",
      status: "suppressed",
    });
    expect(auditRow!.metaJson).not.toContain("Asha");
  });

  test("granted consent → ready with the consent id; a later withdrawal suppresses again", async () => {
    const granted = await recordConsent(patientA.id, "granted");
    const ok = await notif.enqueueCaregiverNotification(R, { patientId: patientA.id });
    expect(ok.notification.status).toBe("ready");
    expect(ok.notification.reason).toBe("");
    expect(ok.notification.consentRecordId).toBe(granted.id);
    expect(ok.delivered).toBe(false);

    const withdrawn = await recordConsent(patientA.id, "withdrawn");
    const sup = await notif.enqueueCaregiverNotification(R, { patientId: patientA.id });
    expect(sup.notification.status).toBe("suppressed");
    expect(sup.notification.reason).toBe("no_granted_consent");
    expect(sup.notification.consentRecordId).toBe(withdrawn.id);
  });

  test("no active caregiver → suppressed no_active_caregiver; an explicit revoked link too", async () => {
    const none = await notif.enqueueCaregiverNotification(R, { patientId: patientNoLinks.id });
    expect(none.notification.status).toBe("suppressed");
    expect(none.notification.reason).toBe("no_active_caregiver");
    expect(none.notification.caregiverLinkId).toBeNull();

    const revoked = await notif.enqueueCaregiverNotification(R, {
      patientId: patientA.id,
      caregiverLinkId: revokedLinkId,
    });
    expect(revoked.notification.status).toBe("suppressed");
    expect(revoked.notification.reason).toBe("no_active_caregiver");
    expect(revoked.notification.caregiverLinkId).toBe(revokedLinkId);
    expect(revoked.notification.caregiverName).toBe("Old Caregiver");
  });

  test("validation and scope: bad input 400, foreign patient/link 404, viewer 403", async () => {
    const badKind = await notif
      .enqueueCaregiverNotification(R, { patientId: patientA.id, kind: "sms_blast" })
      .catch((e) => e);
    expect(badKind.status).toBe(400);
    const badPatient = await notif.enqueueCaregiverNotification(R, { patientId: "bad" }).catch((e) => e);
    expect(badPatient.status).toBe(400);
    const foreignPatient = await notif
      .enqueueCaregiverNotification(R, { patientId: patientB.id })
      .catch((e) => e);
    expect(foreignPatient.status).toBe(404);
    const foreignLink = await notif
      .enqueueCaregiverNotification(R, { patientId: patientA.id, caregiverLinkId: "no-such-link" })
      .catch((e) => e);
    expect(foreignLink.status).toBe(404);
    const viewer = await notif
      .enqueueCaregiverNotification(V, { patientId: patientA.id })
      .catch((e) => e);
    expect(viewer.status).toBe(403);
    const viewerList = await notif.listNotifications(V, { patientId: patientA.id }).catch((e) => e);
    expect(viewerList.status).toBe(403);
  });

  test("list: newest first with counts and deliveryEnabled false; other org cannot see the patient", async () => {
    const list = await notif.listNotifications(R, { patientId: patientA.id });
    expect(list.deliveryEnabled).toBe(false);
    expect(list.notifications.length).toBeGreaterThanOrEqual(4);
    expect(list.counts.ready + list.counts.suppressed).toBe(list.notifications.length);
    expect(list.counts.ready).toBe(1);
    const stamps = list.notifications.map((n) => n.createdAt);
    expect([...stamps].sort().reverse()).toEqual(stamps);
    const foreign = await notif.listNotifications(FR, { patientId: patientA.id }).catch((e) => e);
    expect(foreign.status).toBe(404);
  });

  test("thin routes: GET without patientId and POST with an empty body answer 400", async () => {
    const { GET, POST } = await import("@/app/api/notifications/route");
    const get = await GET(new Request("http://localhost/api/notifications") as never);
    expect(get.status).toBe(400);
    const post = await POST(
      new Request("http://localhost/api/notifications", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(post.status).toBe(400);
  });
});
