/**
 * Leaflet puts a `divIcon`'s `html` option in the marker with
 * `html instanceof Element`. In a pop-out window the element is made by that
 * window, so the test fails in the main window's realm and Leaflet writes
 * "[object HTMLDivElement]" instead. This makes the icon append the element
 * itself, which works in every window.
 */
import type * as L from "leaflet";

/** Minimal shape of the icon methods used here. */
interface ElementIconLike {
  options: { html?: unknown };
  createIcon?: (oldIcon?: HTMLElement) => HTMLElement;
}

/** Change `icon` so its marker holds `element`; the `html` option keeps the element for later reads. */
export function withElement<T extends L.DivIcon>(icon: T, element: HTMLElement): T {
  const like = icon as unknown as ElementIconLike;
  like.options.html = element;
  const create = like.createIcon?.bind(icon);
  if (!create) return icon;
  like.createIcon = (oldIcon) => {
    // Let Leaflet make the empty marker, then add the element ourselves.
    const previous = like.options.html;
    like.options.html = false;
    try {
      const div = create(oldIcon);
      div.appendChild(element);
      return div;
    } finally {
      like.options.html = previous;
    }
  };
  return icon;
}
