import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
afterEach(cleanup);
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has no layout scrolling; match the browser API used by keyboard navigation.
if (typeof HTMLElement !== "undefined") {
  HTMLElement.prototype.scrollIntoView ??= function () {};
}
