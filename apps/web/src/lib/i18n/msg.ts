/** Marks a text for the translators, and gives the same text back. It is a file of its own, so a worker can use it too. */
export const msg = <T extends string>(text: T): T => text;
