/**
 * V4 · L focus return for the side panels (search-and-add, stay) and other in-page editors: when one closes — by
 * Escape, Close, Back or after Add — focus goes back to the control that opened it. When that control is gone (the
 * add row collapsed, the editor was swapped for the panel on a narrow window), it goes to the first fallback still
 * on the page: the day's "Add", then the tab's own add button, then whatever the caller names.
 */
export interface Connected { readonly isConnected: boolean }

export function returnTarget<T extends Connected>(opener: T | null | undefined, fallbacks: readonly (T | null | undefined)[]): T | undefined {
  return [opener, ...fallbacks].find((candidate): candidate is T => !!candidate && candidate.isConnected);
}

/** The controls that open a panel carry this attribute, so the builder can find the day's "Add" again after a render. */
export const addTriggerAttr = "data-add-trigger";
