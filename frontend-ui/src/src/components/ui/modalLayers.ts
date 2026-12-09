const layers: Element[] = [];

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
