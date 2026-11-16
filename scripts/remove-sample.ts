/**
 * REMOVES THE SAMPLE DATA made by scripts/seed-sample.ts (and nothing else): the sample teachers and parents (e-mail domain
 * @sample.stannemarie.local), the sample students and their parents (parent phone numbers starting +255700000), their class and
 * subject assignments, and the fee items and structures whose names end "(sample)". Real records are never touched.
 * Run when the school's real teachers, students and fees are ready:
 *   DATABASE_URL="$NEON_DIRECT_URL" SAMPLE_FOR_LIVE=yes npx tsx scripts/remove-sample.ts
 * The audit log keeps its history (it is append-only by design).
 */
import { db } from "../src/lib/db";
import { SAMPLE_DOMAIN, SAMPLE_PHONE_STORED } from "./sample-markers";

function guard() {
  const raw = process.env.DATABASE_URL ?? "";
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("DATABASE_URL is not set."); }
  const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(u.hostname);
  const name = u.pathname.replace(/^\//, "");
  if (local && /^stanne_(empty|smoke)$/.test(name)) return "local";
  if (/\.neon\.tech$/.test(u.hostname) && process.env.SAMPLE_FOR_LIVE === "yes") return "live";
  throw new Error("Refusing to run: use a local stanne_empty/stanne_smoke database, or set SAMPLE_FOR_LIVE=yes for the live database.");
}

async function main() {
  const where = guard();
  const school = await db.school.findUniqueOrThrow({ where: { code: "SAM" } });
  const schoolId = school.id;
  const guardians = await db.guardian.findMany({ where: { schoolId, phone: { startsWith: SAMPLE_PHONE_STORED } }, select: { id: true, userId: true } });
  const guardianIds = guardians.map((g) => g.id);
  const studentIds = [...new Set((await db.studentGuardian.findMany({ where: { guardianId: { in: guardianIds } }, select: { studentId: true } })).map((r) => r.studentId))];
  const staffUsers = await db.user.findMany({ where: { schoolId, type: "STAFF", email: { endsWith: `@${SAMPLE_DOMAIN}` } }, select: { id: true, staff: { select: { id: true } } } });
  const staffIds = staffUsers.map((u) => u.staff?.id).filter(Boolean) as string[];
  const userIds = [...staffUsers.map((u) => u.id), ...(guardians.map((g) => g.userId).filter(Boolean) as string[])];
  const feeItems = await db.feeItem.findMany({ where: { schoolId, name: { endsWith: "(sample)" } }, select: { id: true } });
  const structures = await db.feeStructure.findMany({ where: { schoolId, name: { endsWith: "(sample)" } }, select: { id: true } });
  const invoices = await db.invoice.count({ where: { schoolId, studentId: { in: studentIds } } });
  const payments = await db.payment.count({ where: { schoolId, studentId: { in: studentIds } } });
  if (invoices || payments) throw new Error(`Stopped: ${invoices} invoices and ${payments} payments exist for sample students. Money records are never deleted; keep these students or reverse the records first.`);
  console.log("• target:", where, "| sample students", studentIds.length, "| parents", guardianIds.length, "| staff", staffUsers.length, "| fee structures", structures.length, "| fee items", feeItems.length);

  await db.$transaction(async (tx) => {
    await tx.classTeacher.deleteMany({ where: { staffId: { in: staffIds } } });
    await tx.subjectTeacher.deleteMany({ where: { staffId: { in: staffIds } } });
    await tx.studentEnrollment.deleteMany({ where: { studentId: { in: studentIds } } });
    await tx.studentGuardian.deleteMany({ where: { studentId: { in: studentIds } } });
    await tx.student.deleteMany({ where: { id: { in: studentIds } } });
    await tx.guardian.deleteMany({ where: { id: { in: guardianIds } } });
    await tx.session.deleteMany({ where: { userId: { in: userIds } } });
    await tx.userRole.deleteMany({ where: { userId: { in: userIds } } });
    await tx.staff.deleteMany({ where: { id: { in: staffIds } } });
    await tx.user.deleteMany({ where: { id: { in: userIds } } });
    await tx.feeStructureLine.deleteMany({ where: { structureId: { in: structures.map((s) => s.id) } } });
    await tx.feeStructure.deleteMany({ where: { id: { in: structures.map((s) => s.id) } } });
    await tx.feeItem.deleteMany({ where: { id: { in: feeItems.map((f) => f.id) } } });
  }, { timeout: 120000 });
  console.log("DONE", JSON.stringify({ students: await db.student.count({ where: { schoolId } }), staff: await db.user.count({ where: { schoolId, type: "STAFF" } }), guardians: await db.guardian.count({ where: { schoolId } }), feeStructures: await db.feeStructure.count({ where: { schoolId } }) }));
}
main().then(() => db.$disconnect()).catch(async (e) => { console.error("FAILED:", e instanceof Error ? e.message : e); await db.$disconnect(); process.exit(1); });
