// Scaled inches preserve exact decimal input until the final rounding operation.
const scale = 1000000n,
  divisor = (12n * scale) ** 2n;
function fixed(value) {
  if (
    !["string", "number"].includes(typeof value) ||
    !/^\d{0,7}(?:\.\d{1,6})?$/.test(String(value)) ||
    value === ""
  )
    throw Error("Enter decimal dimensions with up to six decimal places");
  const [whole, part = ""] = String(value).split(".");
  return BigInt(whole) * scale + BigInt(part.padEnd(6, "0"));
}
function dimension(feet, inches) {
  const extra = fixed(inches === "" || inches === undefined ? 0 : inches);
  const n = fixed(feet) * 12n + extra;
  if (!n || extra >= 12n * scale) throw Error("Dimensions must be positive and inches below 12");
  return n;
}
export function area(rows) {
  const total = rows.reduce((sum, r) => {
    const q = r.quantity === undefined || r.quantity === "" ? 1 : r.quantity;
    if (!["number", "string"].includes(typeof q) || !/^\d{1,7}$/.test(String(q)) || !Number(q))
      throw Error("Use a positive whole quantity");
    return sum + dimension(r.width, r.widthInches) * dimension(r.height, r.heightInches) * BigInt(q);
  }, 0n);
  const cents = (total * 100n + divisor / 2n) / divisor;
  return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
}
