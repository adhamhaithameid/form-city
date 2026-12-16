/** One definition of the share id and edit token shapes. The Worker makes the same ones (apps/worker/src/ids.ts). */
export const SHARE_ID = /^[A-Za-z0-9_-]{22}$/; // 128 random bits, base64url
export const TOKEN = /^[A-Za-z0-9_-]{16,200}$/;
