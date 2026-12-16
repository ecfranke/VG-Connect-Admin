const CJK = /[\u3400-\u9fff\uf900-\ufaff]/

/**
 * One display name from first + last: Chinese names surname first with no
 * space (李明), others "First Last". Same rule as the public site.
 */
export function fullName(first: string, last: string) {
  const f = first.trim()
  const l = last.trim()
  if (CJK.test(f) || CJK.test(l)) return `${l}${f}`
  return [f, l].filter(Boolean).join(" ")
}

/**
 * Split an older single-field name: English at the last space
 * ("Mary Ann Lee" → Mary Ann / Lee); Chinese or one word → all in first name.
 */
export function splitName(name: string) {
  const n = name.trim().replace(/\s+/g, " ")
  if (CJK.test(n) || !n.includes(" ")) return { firstName: n, lastName: "" }
  const i = n.lastIndexOf(" ")
  return { firstName: n.slice(0, i), lastName: n.slice(i + 1) }
}
