// The four department slugs seeded in database/schema.sql (PRD §3, #21).
export const DEPARTMENTS = [
  { slug: "sanitation", name: "Sanitation" },
  { slug: "electrical", name: "Electrical" },
  { slug: "roads", name: "Roads" },
  { slug: "water", name: "Water" },
];

export function departmentName(slug) {
  return DEPARTMENTS.find((department) => department.slug === slug)?.name ?? null;
}

export function departmentSlug(name) {
  return DEPARTMENTS.find((department) => department.name === name)?.slug ?? null;
}
