/**
 * V4 · L demo search source. In the product the place library and the hotel list come from the server, so a search
 * takes a moment and can fail. The lab simulates both so the loading and error states can be seen and reviewed:
 * every search waits a short, realistic delay; `?latency=slow` stretches it; `?fail=places`, `?fail=hotels` or
 * `?fail=all` makes the first attempt in a panel fail, and Try again then succeeds.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type SearchSource = "places" | "hotels";
export type SearchState<T> =
  | { status: "loading"; results: T[] | null }
  | { status: "ready"; results: T[] }
  | { status: "error"; results: null };

/** How long a demo search takes, in ms. */
export function demoLatency(search: string): number {
  return new URLSearchParams(search).get("latency") === "slow" ? 1600 : 380;
}

/** Whether this attempt fails in the demo: only the first attempt of a panel, and only when the URL asks for it. */
export function demoFails(source: SearchSource, attempt: number, search: string): boolean {
  const fail = new URLSearchParams(search).get("fail");
  return attempt === 0 && (fail === source || fail === "all");
}

/**
 * Runs `find` after the demo delay whenever `key` changes. While a new search runs, the last results stay on screen
 * (dimmed by the caller) so typing doesn't flash a skeleton on every key; the skeleton shows only when there is
 * nothing to show yet.
 */
export function useDemoSearch<T>(source: SearchSource, key: string, find: () => T[]): { state: SearchState<T>; retry: () => void } {
  const [state, setState] = useState<SearchState<T>>({ status: "loading", results: null });
  const [attempt, setAttempt] = useState(0);
  const findRef = useRef(find);
  findRef.current = find;
  const last = useRef<T[] | null>(null);
  useEffect(() => {
    setState({ status: "loading", results: last.current });
    const search = typeof location === "undefined" ? "" : location.search;
    const timer = setTimeout(() => {
      if (demoFails(source, attempt, search)) { last.current = null; setState({ status: "error", results: null }); return; }
      const results = findRef.current();
      last.current = results;
      setState({ status: "ready", results });
    }, demoLatency(search));
    return () => clearTimeout(timer);
  }, [source, key, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
