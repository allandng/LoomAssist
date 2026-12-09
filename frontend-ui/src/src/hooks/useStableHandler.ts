import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * A function that keeps one identity for the life of the component and always
 * runs the latest `fn`. For callbacks handed to a library that treats a new
 * function as a changed option: FullCalendar resets its options when any prop
 * changes identity, and a reset in the middle of a drag loses the drop.
 *
 * Call the result from event handlers, never during render.
 */
export function useStableHandler<Args extends unknown[], R>(fn: (...args: Args) => R): (...args: Args) => R {
  const latest = useRef(fn);
  useLayoutEffect(() => { latest.current = fn; });
  return useCallback((...args: Args) => latest.current(...args), []);
}
