import type { HandleClientError } from '@sveltejs/kit/hooks';
import { telemetry } from './lib/telemetry';
import { keepError } from './lib/telemetry/crash';

// For the report that a person can send by hand. Nothing leaves the page.
addEventListener('error', (e) => keepError(e.error));
addEventListener('unhandledrejection', (e) => keepError(e.reason));

// SvelteKit catches errors in load and render. Report them. The scrubber drops the message.
export const handleError: HandleClientError = ({ error }) => {
  keepError(error);
  telemetry.captureError(error);
  return { message: 'Something went wrong.' };
};
