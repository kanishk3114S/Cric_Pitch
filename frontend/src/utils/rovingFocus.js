/**
 * Arrow-key, Home and End movement between sibling controls marked with `data-roving`.
 * Attach to the container's onKeyDown. Returns the newly focused element, if any.
 */
export function moveRovingFocus(event) {
  const items = [...event.currentTarget.querySelectorAll('[data-roving]:not([disabled])')];
  const index = items.indexOf(event.target.closest('[data-roving]'));
  if (index === -1) return null;
  const last = items.length - 1;
  const next = {
    ArrowRight: index === last ? 0 : index + 1,
    ArrowDown: index === last ? 0 : index + 1,
    ArrowLeft: index === 0 ? last : index - 1,
    ArrowUp: index === 0 ? last : index - 1,
    Home: 0,
    End: last,
  }[event.key];
  if (next === undefined) return null;
  event.preventDefault();
  items[next].focus();
  return items[next];
}
