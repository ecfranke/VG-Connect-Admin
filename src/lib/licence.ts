/**
 * Some provinces build the date of birth into the driver's licence number.
 * We compare it with the birth date the customer typed. A mismatch doesn't
 * block the inquiry; it's flagged so staff check the card in person.
 *
 *   ON  A####-####Y-YMMDD   15 chars; last 6 digits = YYMMDD
 *   QC  A####-DDMMYY-##     13 chars; DDMMYY in the middle
 *   NL  AYYMMDD###          YYMMDD right after the letter
 *   NS  AAAAADDMMYY###      DDMMYY after the 5 letters
 *
 * ON and QC have added 50 to the month for women, so both are accepted.
 * Other provinces' numbers don't contain the birth date: "unchecked".
 */
export type DobCheck = "match" | "mismatch" | "format" | "unchecked"

const FORMATS: Record<
  string,
  { re: RegExp; read: (m: RegExpExecArray) => [string, string, string] }
> = {
  ON: {
    re: /^[A-Z]\d{8}(\d{2})(\d{2})(\d{2})$/,
    read: (m) => [m[1], m[2], m[3]],
  },
  QC: {
    re: /^[A-Z]\d{4}(\d{2})(\d{2})(\d{2})\d{2}$/,
    read: (m) => [m[3], m[2], m[1]],
  },
  NL: {
    re: /^[A-Z](\d{2})(\d{2})(\d{2})\d{0,3}$/,
    read: (m) => [m[1], m[2], m[3]],
  },
  NS: {
    re: /^[A-Z]{1,5}(\d{2})(\d{2})(\d{2})\d{3}$/,
    read: (m) => [m[3], m[2], m[1]],
  },
}

/** @param birthDate YYYY-MM-DD */
export function checkLicenceDob(
  region: string | null | undefined,
  number: string,
  birthDate: string
): DobCheck {
  const f = region ? FORMATS[region] : undefined
  if (!f) return "unchecked"
  const m = f.re.exec(number.toUpperCase().replace(/[\s-]/g, ""))
  if (!m) return "format"
  const [yy, mm, dd] = f.read(m)
  const [y, mo, d] = birthDate.split("-")
  const monthOk = Number(mm) === Number(mo) || Number(mm) === Number(mo) + 50
  return yy === y.slice(2) && monthOk && dd === d ? "match" : "mismatch"
}
