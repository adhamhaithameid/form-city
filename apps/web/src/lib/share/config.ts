declare const __API_URL__: string; // set in vite.config.ts from PUBLIC_API_URL

/** Where the share Worker lives. Empty means the same origin: the dev server proxies /api. */
export const API_URL: string = typeof __API_URL__ === 'string' ? __API_URL__ : '';
