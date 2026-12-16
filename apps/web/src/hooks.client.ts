import type { HandleClientError } from '@sveltejs/kit/hooks';
import { telemetry } from './lib/telemetry';

// SvelteKit catches errors in load and render. Report them. The scrubber drops the message.
export const handleError: HandleClientError = ({ error }) => {
  telemetry.captureError(error);
  return { message: 'Something went wrong.' };
};
