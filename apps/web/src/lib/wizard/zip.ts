/** An .xlsx file is a zip. A small one can grow to gigabytes, so ask for its real size before anything unpacks it. */

const END = 0x06054b50; // the last record of a zip
const ENTRY = 0x02014b50; // one file in the list of files
const END_SIZE = 22;
const ENTRY_SIZE = 46;

/** The bytes of all files in the zip, as its own list says. Infinity when the list cannot be read. */
export function unzippedSize(buffer: ArrayBuffer): number {
  const v = new DataView(buffer);
  // A comment of up to 65535 bytes can follow the last record.
  const stop = Math.max(0, buffer.byteLength - END_SIZE - 0xffff);
  let end = buffer.byteLength - END_SIZE;
  while (end >= stop && v.getUint32(end, true) !== END) end--;
  if (end < stop) return Infinity;
  const files = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  let total = 0;
  for (let i = 0; i < files; i++) {
    if (at + ENTRY_SIZE > buffer.byteLength || v.getUint32(at, true) !== ENTRY) return Infinity;
    total += v.getUint32(at + 24, true);
    at += ENTRY_SIZE + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return total;
}
