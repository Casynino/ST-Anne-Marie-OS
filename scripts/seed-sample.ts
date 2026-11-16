/**
 * SAMPLE PEOPLE AND FEES, for a school that is still waiting for its real lists (Nino, 2026-11-16: "use random data for now ... fake data that makes sense").
 * Everything here is MADE UP and clearly marked so it can be removed in one step (scripts/remove-sample.ts) when the real data arrives:
 *   - 8 teachers with sign-ins, e-mail domain @sample.stannemarie.local, with their class and subject assignments for the current year,
 *   - 57 students across the 16 classes, each with a parent whose phone number starts with 0700000 (a number series that is not real),
 *   - 5 parent sign-ins (same sample e-mail domain),
 *   - fee items and a fee structure per level, every name ending "(sample)".
 * NO invoices, NO payments, NO receipts: money records are never made up. All records go through the real services (rules + audit trail).
 * Safe to run again (skipped when sample students already exist).
 *
 * Guard: a local stanne_empty|stanne_smoke database, or the live Neon database only with SAMPLE_FOR_LIVE=yes.
 */
import { db } from "../src/lib/db";
import { buildAuthContext } from "../src/lib/auth/context";
import { todayInTimezone } from "../src/lib/dates";
import * as academics from "../src/server/academics";
import * as fees from "../src/server/fees";
import * as portal from "../src/server/portal";
import * as students from "../src/server/students";
import * as users from "../src/server/users";
import { SAMPLE_DOMAIN, SAMPLE_PHONE_PREFIX, SAMPLE_PHONE_STORED } from "./sample-markers";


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
const log = (...a: unknown[]) => console.log("•", ...a);
let seed = 20261116;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
const FEMALE = ["Neema", "Rehema", "Zawadi", "Amina", "Fatuma", "Mariam", "Rose", "Lucy", "Happy", "Grace", "Joyce", "Upendo", "Furaha", "Asha", "Salma", "Witness", "Beatrice", "Tumaini", "Irene", "Esther", "Mwajuma", "Anna", "Catherine"] as const;
const MALE = ["Baraka", "Emmanuel", "Kelvin", "Jonas", "Hassan", "Peter", "Daniel", "Juma", "Elia", "Godfrey", "Isaya", "Samson", "Rajabu", "Michael", "Josephat", "Frank", "Vincent", "Yusuf", "Amani", "Dickson", "Gabriel", "Omari"] as const;
const SURNAMES = ["Mwakasege", "Mushi", "Kimaro", "Massawe", "Mbwambo", "Kileo", "Salum", "Mrema", "Mwita", "Tarimo", "Kessy", "Msuya", "Haji", "Lyimo", "Ngowi", "Rashid", "Mollel", "Swai", "Komba", "Chuwa", "Shirima", "Mallya", "Kitomari", "Mkude"] as const;
let phoneNo = 0;
const phone = () => `${SAMPLE_PHONE_PREFIX}${String(++phoneNo).padStart(3, "0")}`;

async function main() {
  const where = guard();
  const school = await db.school.findUniqueOrThrow({ where: { code: "SAM" } });
  const schoolId = school.id;
  const owner = await db.user.findFirstOrThrow({ where: { schoolId, roles: { some: { role: { key: "super_admin" } } } }, orderBy: { createdAt: "asc" } });
  const admin = await buildAuthContext(owner.id);
  const yearNo = Number(todayInTimezone(school.timezone).slice(0, 4));
  const year = await db.academicYear.findFirstOrThrow({ where: { schoolId, name: String(yearNo) } });
  log("target:", where, "| school:", school.name);
  if (await db.guardian.count({ where: { schoolId, phone: { startsWith: SAMPLE_PHONE_STORED } } })) { console.log("Sample data is already there; nothing to do."); return; }
  const cls = async (name: string) => db.schoolClass.findFirstOrThrow({ where: { schoolId, name } });
  const subj = async (code: string) => db.subject.findFirstOrThrow({ where: { schoolId, code } });
  const credentials: { who: string; email: string; password: string }[] = [];

  // 1. teachers
  const TEACHERS = [
    { key: "neema", fullName: "Neema Mushi", jobTitle: "Class Teacher, Nursery", classTeacher: "Pre-Unit", subjects: [["ENG", ["Baby Class", "Middle Class", "Pre-Unit"]], ["KISW", ["Baby Class", "Middle Class", "Pre-Unit"]], ["MATH", ["Baby Class", "Middle Class", "Pre-Unit"]]] },
    { key: "baraka", fullName: "Baraka Mwakasege", jobTitle: "Class Teacher, Standard I", classTeacher: "Standard I", subjects: [["ENG", ["Standard I", "Standard II", "Standard III"]], ["KISW", ["Standard I", "Standard II", "Standard III"]]] },
    { key: "rehema", fullName: "Rehema Kimaro", jobTitle: "Class Teacher, Standard IV", classTeacher: "Standard IV", subjects: [["MATH", ["Standard I", "Standard II", "Standard III", "Standard IV"]], ["SCI", ["Standard I", "Standard II", "Standard III", "Standard IV"]]] },
    { key: "elia", fullName: "Elia Massawe", jobTitle: "Class Teacher, Standard VII", classTeacher: "Standard VII", subjects: [["SCI", ["Standard V", "Standard VI", "Standard VII"]], ["SST", ["Standard IV", "Standard V", "Standard VI", "Standard VII"]], ["CIV", ["Standard IV", "Standard V", "Standard VI", "Standard VII"]]] },
    { key: "zawadi", fullName: "Zawadi Mrema", jobTitle: "English Teacher, Class Teacher Form I", classTeacher: "Form I", subjects: [["ENG", ["Standard IV", "Standard V", "Standard VI", "Standard VII", "Form I", "Form II", "Form III", "Form IV"]]] },
    { key: "hassan", fullName: "Hassan Juma", jobTitle: "Mathematics Teacher, Class Teacher Form II", classTeacher: "Form II", subjects: [["MATH", ["Standard V", "Standard VI", "Standard VII", "Form I", "Form II", "Form III", "Form IV"]]] },
    { key: "grace", fullName: "Grace Tarimo", jobTitle: "Science Teacher, Class Teacher Form III", classTeacher: "Form III", subjects: [["PHY", ["Form I", "Form II", "Form III", "Form IV"]], ["CHEM", ["Form I", "Form II", "Form III", "Form IV"]], ["BIO", ["Form I", "Form II", "Form III", "Form IV"]]] },
    { key: "peter", fullName: "Peter Ngowi", jobTitle: "Humanities Teacher, Class Teacher Form IV", classTeacher: "Form IV", subjects: [["KISW", ["Standard IV", "Standard V", "Standard VI", "Standard VII", "Form I", "Form II", "Form III", "Form IV"]], ["HIST", ["Form I", "Form II", "Form III", "Form IV"]], ["GEO", ["Form I", "Form II", "Form III", "Form IV"]], ["CIV", ["Form I", "Form II", "Form III", "Form IV"]]] },
  ] as const;
  for (const t of TEACHERS) {
    const email = `${t.key}@${SAMPLE_DOMAIN}`;
    const res = (await users.createStaffUser(admin, { fullName: t.fullName, email, department: "teaching", jobTitle: t.jobTitle })) as { temporaryPassword?: string };
    credentials.push({ who: `Teacher ${t.fullName}`, email, password: res.temporaryPassword ?? "(see Users page: reset it)" });
    const ctx = await buildAuthContext((await db.user.findFirstOrThrow({ where: { schoolId, email } })).id);
    await academics.setClassTeacher(admin, { academicYearId: year.id, classId: (await cls(t.classTeacher)).id, staffId: ctx.staffId! });
    for (const [code, classes] of t.subjects) for (const c of classes) {
      try { await academics.addSubjectTeacher(admin, { academicYearId: year.id, classId: (await cls(c)).id, subjectId: (await subj(code)).id, staffId: ctx.staffId! }); } catch (e) { log("skipped", t.fullName, code, c, e instanceof Error ? e.message : e); }
    }
    log("teacher", t.fullName);
  }

  // 2. students with parents, a sensible spread: a few in each nursery class, more in primary, some in O-Level, a handful in A-Level
  const PLAN: [string, number, number][] = [["Baby Class", 3, 2023], ["Middle Class", 3, 2022], ["Pre-Unit", 3, 2021], ["Standard I", 4, 2019], ["Standard II", 4, 2018], ["Standard III", 4, 2017], ["Standard IV", 4, 2016], ["Standard V", 4, 2015], ["Standard VI", 4, 2014], ["Standard VII", 4, 2013], ["Form I", 4, 2012], ["Form II", 4, 2011], ["Form III", 4, 2010], ["Form IV", 4, 2009], ["Form V", 2, 2008], ["Form VI", 2, 2007]];
  let made = 0;
  for (const [className, n, born] of PLAN) {
    const c = await cls(className);
    for (let i = 0; i < n; i++) {
      const female = rnd() < 0.5, last = pick(SURNAMES), g1Female = rnd() < 0.7;
      const guardians: Record<string, unknown>[] = [{ fullName: `${pick(g1Female ? FEMALE : MALE)} ${last}`, phone: phone(), relationship: g1Female ? "MOTHER" : "FATHER", isPrimary: "on", receivesNotifications: "on" }];
      if (i === 0) guardians.push({ fullName: `${pick(g1Female ? MALE : FEMALE)} ${last}`, phone: phone(), relationship: g1Female ? "FATHER" : "MOTHER", receivesNotifications: "on" });
      for (let attempt = 0; ; attempt++) {
        try {
          await students.createStudent(admin, { firstName: pick(female ? FEMALE : MALE), lastName: last, gender: female ? "FEMALE" : "MALE", dateOfBirth: `${born}-${String(1 + Math.floor(rnd() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}`, admissionDate: `${yearNo}-01-12`, classId: c.id, guardians });
          made++;
          break;
        } catch (e) { if (attempt > 5) throw e; }
      }
    }
  }
  log("students", made);

  // 3. five parent sign-ins
  const parentsFirst = await db.guardian.findMany({ where: { schoolId, phone: { startsWith: SAMPLE_PHONE_STORED }, userId: null, students: { some: { isPrimary: true } } }, orderBy: { createdAt: "asc" }, take: 40 });
  const chosen = [0, 9, 18, 27, 36].map((i) => parentsFirst[i]).filter(Boolean);
  let pn = 0;
  for (const g of chosen) {
    pn++;
    const email = `parent${pn}@${SAMPLE_DOMAIN}`;
    const res = (await portal.createGuardianAccount(admin, g!.id, { email })) as { temporaryPassword?: string };
    credentials.push({ who: `Parent ${g!.fullName}`, email, password: res.temporaryPassword ?? "(see the parent's page: reset it)" });
  }
  log("parent sign-ins", chosen.length);

  // 4. fee items and a structure per level (sample amounts per term; the real amounts replace them in Finance > Fees)
  const tuition = await fees.createFeeItem(admin, { name: "Tuition (sample)", category: "TUITION" });
  const exam = await fees.createFeeItem(admin, { name: "Examination fee (sample)", category: "EXAM" });
  await fees.createFeeItem(admin, { name: "School bus (sample)", category: "TRANSPORT" });
  for (const [levelName, amount] of [["Nursery", 350_000], ["Primary", 450_000], ["O-Level", 600_000], ["A-Level", 700_000]] as const) {
    const level = await db.academicLevel.findFirstOrThrow({ where: { schoolId, name: levelName } });
    await fees.createStructure(admin, { academicYearId: year.id, name: `${levelName} fees ${yearNo} (sample)`, levelId: level.id, lines: [{ feeItemId: tuition.id, amount: String(amount), termSequence: null }, { feeItemId: exam.id, amount: "30000", termSequence: null }] });
  }
  log("fee items and structures");

  console.log("COUNTS", JSON.stringify({ students: await db.student.count({ where: { schoolId } }), staff: await db.user.count({ where: { schoolId, type: "STAFF" } }), parents: await db.guardian.count({ where: { schoolId, userId: { not: null } } }), feeStructures: await db.feeStructure.count({ where: { schoolId } }), invoices: await db.invoice.count({ where: { schoolId } }), payments: await db.payment.count({ where: { schoolId } }) }));
  console.log("CREDENTIALS " + JSON.stringify(credentials));
}
main().then(() => db.$disconnect()).catch(async (e) => { console.error("FAILED:", e instanceof Error ? e.message : e); await db.$disconnect(); process.exit(1); });
