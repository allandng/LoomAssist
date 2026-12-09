import type { ApiError } from '../../api';

function isApiError(err: unknown): err is ApiError {
  return err instanceof Error && err.name === 'ApiError' && typeof (err as ApiError).status === 'number';
}

/**
 * Error copy for the Courses, Journal and Inbox screens: what failed, then
 * why in words a desktop user can act on. An ApiError means the local service
 * answered with an error; anything else means it did not answer.
 */
export function serviceError(failed: string, err: unknown): string {
  return isApiError(err)
    ? `${failed} LoomAssist's local service returned an error (${err.status}).`
    : `${failed} LoomAssist's local service did not respond. Retry, or restart the app.`;
}
