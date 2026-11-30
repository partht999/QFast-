/** "07" -> "Table 07"; "Table 07" and "Patio 2" stay as they are. */
export function tableLabel(name?: string | null) {
  if (!name) return '';
  return /^\d+[a-z]?$/i.test(name.trim()) ? `Table ${name.trim()}` : name.trim();
}
