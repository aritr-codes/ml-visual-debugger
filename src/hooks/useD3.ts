import { useRef, useEffect } from "react";

/**
 * Hook to integrate D3 with React. Returns a ref to attach to a container element.
 * The renderFn is called whenever dependencies change.
 */
export function useD3<E extends HTMLElement = HTMLDivElement>(
  renderFn: (container: E) => void,
  deps: unknown[]
): React.RefObject<E | null> {
  const ref = useRef<E>(null);

  useEffect(() => {
    if (ref.current) {
      renderFn(ref.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}
