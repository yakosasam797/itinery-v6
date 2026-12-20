import { SegmentedControl } from "@paryatech/ui";

export type CompareMode = "a" | "b";

/** V4 · D demo: which option-comparison exploration the customer page shows (`?compare=a|b`, default a). */
export function compareMode(params = new URLSearchParams(globalThis.location?.search)): CompareMode {
  return params.get("compare") === "b" ? "b" : "a";
}

const options = [
  { value: "a", label: "Side by side" },
  { value: "b", label: "Inline" },
];

/** Staff-only switch between the two explorations. It reloads the page so every section re-reads the mode. */
export function CompareModeSwitch({ className }: { className?: string }) {
  const choose = (value: string) => {
    const url = new URL(location.href);
    url.searchParams.set("compare", value === "b" ? "b" : "a");
    location.replace(url.href);
  };
  return <SegmentedControl aria-label="Compare options exploration" size="sm" className={className} options={options} value={compareMode()} onValueChange={choose} />;
}
