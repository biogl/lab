// The closed list of categories. A component lives in a folder named after one of them.
// The category never shows in a public URL. Adding one takes a new version of lab.
export const CATEGORIES = {
  dna: "DNA",
  rna: "RNA",
  protein: "Proteins",
  cell: "Cells",
  membrane: "Membranes",
  motor: "Molecular motors",
  neuro: "Neurons",
  development: "Development",
  evolution: "Evolution",
  ecology: "Ecology",
  microbe: "Microbes",
  plant: "Plants",
  physiology: "Physiology",
} as const;

export type Category = keyof typeof CATEGORIES;
