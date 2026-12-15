/**
 * Seed the starting group categories.
 *
 * Choosing one is REQUIRED to create a group, so with an empty table
 * nobody can create anything and `createGroup` refuses every attempt
 * with "Choose what this group is about."
 *
 * The emojis are the ones the app already draws as line icons
 * (Mobile/scripts/build-icons.js, EMOJI), so a tile never falls back
 * to a colour emoji.
 *
 * Run it once after `npm run db:migrate`:
 *   npm run db:seed-group-categories
 *
 * Idempotent: upserted by slug with an EMPTY `update`, so re-running
 * fills in anything missing and never overwrites a name, colour or
 * sort order somebody has since changed.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

const CATEGORIES: Array<{ name: string; description: string; emoji: string; color: string; sortOrder?: number }> = [
  { name: "Recovery & sobriety", emoji: "🌱", color: "#22c55e", description: "Staying sober together, and helping others start." },
  { name: "Mental health", emoji: "🧠", color: "#8b5cf6", description: "Support, awareness and better care for the mind." },
  { name: "Animals & wildlife", emoji: "🐾", color: "#f59e0b", description: "Rescues, shelters and protecting wildlife." },
  { name: "Environment & climate", emoji: "🌍", color: "#10b981", description: "Clean-ups, green spaces and climate action." },
  { name: "Neighbourhood & community", emoji: "🏙️", color: "#0ea5e9", description: "Making the place you live better for everyone." },
  { name: "Health & disability", emoji: "🩺", color: "#ef4444", description: "Access, care and support for health conditions and disability." },
  { name: "Children & families", emoji: "👪", color: "#ec4899", description: "Looking out for kids, parents and carers." },
  { name: "Housing & homelessness", emoji: "🏠", color: "#f97316", description: "A safe home for everyone." },
  { name: "Disaster relief", emoji: "🛟", color: "#dc2626", description: "Helping people through floods, fires and emergencies." },
  { name: "Education & youth", emoji: "🎓", color: "#3b82f6", description: "Learning, mentoring and opportunities for young people." },
  { name: "Human rights & justice", emoji: "⚖️", color: "#6366f1", description: "Fairness, equality and standing up for others." },
  { name: "Peace & kindness", emoji: "🕊️", color: "#14b8a6", description: "Everyday kindness and bringing people together." },
  // Last on purpose, after anything the team adds later (they start at 0).
  { name: "Other", emoji: "✨", color: "#64748b", description: "Anything else people come together for.", sortOrder: 999 },
];

async function main() {
  console.log("Seeding group categories…");
  let created = 0;
  let kept = 0;

  for (const [i, c] of CATEGORIES.entries()) {
    const slug = slugify(c.name);
    const before = await prisma.groupCategory.findUnique({ where: { slug }, select: { id: true } });
    await prisma.groupCategory.upsert({
      where: { slug },
      create: { name: c.name, slug, description: c.description, emoji: c.emoji, color: c.color, sortOrder: c.sortOrder ?? i, isActive: true },
      update: {},
    });
    if (before) kept += 1;
    else {
      created += 1;
      console.log(`  ✓ ${c.emoji}  ${c.name}`);
    }
  }

  const active = await prisma.groupCategory.count({ where: { isActive: true } });
  console.log(`\n  ${created} created, ${kept} already present.`);
  console.log(`  ${active} active — members can now create a group.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
