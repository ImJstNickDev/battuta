/** The languages of `content/code`, by the names that they give themselves. */
export const CODE = [
  { id: "javascript", name: "JavaScript" },
  { id: "typescript", name: "TypeScript" },
  { id: "python", name: "Python" },
  { id: "rust", name: "Rust" },
  { id: "go", name: "Go" },
  { id: "c", name: "C" },
  { id: "html", name: "HTML" },
  { id: "css", name: "CSS" },
  { id: "sql", name: "SQL" },
] as const;

export const codeName = (id: string): string => CODE.find((one) => one.id === id)?.name ?? id;
