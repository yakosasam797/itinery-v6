import { createContext, useContext } from "react";
import { costingRouteFirstVersion, directRoomRatesVersion, dualViewItineraryVersion, familyRouteFirstVersion, practicalItineraryVersion, roomWorksheetRouteFirstVersion, routeFirstVersion, unifiedRouteFirstVersion } from "./route-first/handoff";

type Variant = "A" | "B";

// V4 A and B share proposals, supply and the brand kit. Keep any B-only fields
// additive and gate their use so A can still read and edit the shared records.
export const VariantContext = createContext<Variant>("A");
export const useVariant = () => useContext(VariantContext);

const laterVersions = ["n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z", "aa", "ab", "ac", "ad", "ae", routeFirstVersion, unifiedRouteFirstVersion, familyRouteFirstVersion, costingRouteFirstVersion, roomWorksheetRouteFirstVersion, directRoomRatesVersion, practicalItineraryVersion, dualViewItineraryVersion] as const;
type LaterVersion = (typeof laterVersions)[number];
type Round4Version = "m" | LaterVersion;
const isLaterVersion = (value: string | null): value is LaterVersion =>
  laterVersions.some((version) => version === value);

function buildsOn(first: LaterVersion, params = new URLSearchParams(globalThis.location?.search)) {
  const version = params.get("version");
  return isLaterVersion(version) && laterVersions.indexOf(version) >= laterVersions.indexOf(first);
}

/** Each later V4 variation inherits the preceding variations' behaviour unless it replaces it. */
export function isVariantB(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("n", params);
}

/** True on V4 · C and the versions built on it (D, E). Gate C changes on this so V4 · B stays untouched. */
export function isVariantC(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("o", params);
}

/** True on V4 · D and on E (which builds on D). Gate D changes on this so V4 · C stays untouched. */
export function isVariantD(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("p", params);
}

/** True on V4 · E and on F (which builds on E). Gate E changes on this so V4 · D stays untouched. */
export function isVariantE(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("q", params);
}

/** True on V4 · F and on G (which builds on F). Gate F changes on this so V4 · E stays untouched. */
export function isVariantF(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("r", params);
}

/** True on V4 · G and on H (which builds on G). Gate G changes on this so V4 · F stays untouched. */
export function isVariantG(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("s", params);
}

/** True on V4 · H and on J (which builds on H). Gate H changes on this so V4 · G stays untouched. */
export function isVariantH(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("t", params);
}

/** True on V4 · J and on K (which builds on J). Gate J changes on this so V4 · H stays untouched. */
export function isVariantJ(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("u", params);
}

/** True on V4 · K (`v`) and on L (`w`, which builds on K). Gate every K-only change on this so V4 · J stays exactly as reviewed. */
export function isVariantK(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("v", params);
}

/** True on V4 · L (`w`) and on M (`x`, which builds on L). Gate every L-only change on this so V4 · K stays exactly as reviewed. */
export function isVariantL(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn("w", params);
}

/** The continuous timeline introduced in M also powers N. */
export function isVariantM(params?: URLSearchParams) {
  return buildsOn("x", params);
}

export function isVariantN(params?: URLSearchParams) {
  return buildsOn("y", params);
}

export function isVariantO(params?: URLSearchParams) {
  return buildsOn("z", params);
}

export function isVariantP(params?: URLSearchParams) {
  return buildsOn("aa", params);
}

export function isVariantQ(params?: URLSearchParams) {
  return buildsOn("ab", params);
}

export function isVariantR(params?: URLSearchParams) {
  return buildsOn("ac", params);
}

export function isVariantS(params?: URLSearchParams) {
  return buildsOn("ad", params);
}

export function isVariantT(params?: URLSearchParams) {
  return buildsOn("ae", params);
}

export function isRouteFirst(params = new URLSearchParams(globalThis.location?.search)) {
  return params.get("version") === routeFirstVersion || isVariantAG(params);
}

export function isVariantAG(params = new URLSearchParams(globalThis.location?.search)) {
  return params.get("version") === unifiedRouteFirstVersion || isVariantAH(params);
}

export function isVariantAH(params = new URLSearchParams(globalThis.location?.search)) {
  return buildsOn(familyRouteFirstVersion, params);
}

export function isVariantAI(params?: URLSearchParams) {
  return buildsOn(costingRouteFirstVersion, params);
}

export function isVariantAJ(params?: URLSearchParams) {
  return buildsOn(roomWorksheetRouteFirstVersion, params);
}

export function isVariantAK(params?: URLSearchParams) {
  return buildsOn(directRoomRatesVersion, params);
}

export function isVariantAL(params?: URLSearchParams) {
  return buildsOn(practicalItineraryVersion, params);
}

export function isVariantAM(params = new URLSearchParams(globalThis.location?.search)) {
  return params.get("version") === dualViewItineraryVersion;
}

/** V4 · F server-rendered PDF: `proposal.html?version=r&pdfRender=1` renders only the customer document for headless Chrome. */
export function isPdfRender(params = new URLSearchParams(globalThis.location?.search)) {
  return isVariantF(params) && params.get("pdfRender") === "1";
}

export function bVersion(params = new URLSearchParams(globalThis.location?.search)): LaterVersion {
  const version = params.get("version");
  return isLaterVersion(version) ? version : "n";
}

export function isStaffClientPreview(params: URLSearchParams) {
  return isVariantB(params) && params.has("customerPreview") && params.get("staff") === "1"
    && !params.has("share") && !params.has("examplePreview");
}

export function round4Version(params?: URLSearchParams) {
  return isVariantB(params) ? bVersion(params) : "m";
}

export function isRound4Version(value: string | null): value is Round4Version {
  return value === "m" || isLaterVersion(value);
}
