/**
 * Normalizes Israeli phones to local format with leading 0.
 * Mobile: 05XXXXXXXX · Landline: 02/03/04/08/09xxxxxxx · 07x…
 * Excel often strips the leading 0 from numeric cells (03… → 3xxxxxxx).
 */
export function normalizeIsraeliPhone(phone) {
  if (phone == null || phone === "") return "";

  let value = String(phone).trim();
  if (typeof phone === "number" && Number.isFinite(phone)) {
    value = String(Math.trunc(phone));
  }

  value = value.replace(/[\s\-()]/g, "");

  if (value.startsWith("+972")) {
    value = `0${value.slice(4)}`;
  } else if (value.startsWith("972")) {
    value = `0${value.slice(3)}`;
  }

  value = value.replace(/\D/g, "");

  // Mobile: 05XXXXXXXX → 5XXXXXXXX (9 digits) after Excel drops the 0
  if (value.startsWith("5") && value.length === 9) {
    value = `0${value}`;
  }
  // Landline 02/03/04/08/09 → 8 digits after Excel drops the 0 (e.g. 39160700 → 039160700)
  else if (/^[23489]\d{7}$/.test(value)) {
    value = `0${value}`;
  }
  // 07x → 9 digits after Excel drops the 0
  else if (value.startsWith("7") && value.length === 9) {
    value = `0${value}`;
  }

  return value;
}
