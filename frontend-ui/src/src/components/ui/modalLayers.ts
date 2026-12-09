/**
 * Open modal layers, oldest first. A sheet and the confirm opened over it are
 * both modal; only the newest one may move focus on Tab, or the two traps
 * fight and focus lands behind the confirm.
 */
const layers: Element[] = [];

/** Registers an open layer; the returned function removes it. */
export function pushModalLayer(el: Element): () => void {
  layers.push(el);
  return () => {
    const i = layers.lastIndexOf(el);
    if (i >= 0) layers.splice(i, 1);
  };
}

export function isTopModalLayer(el: Element | null): boolean {
  return el !== null && layers[layers.length - 1] === el;
}
