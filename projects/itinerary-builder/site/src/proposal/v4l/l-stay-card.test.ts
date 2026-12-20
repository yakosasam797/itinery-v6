import { describe, expect, it } from "vitest";
import { stayPhoto, stayStatus } from "./l-stay-card";

describe("V4 · L stay card", () => {
  it("shows exactly one booking status", () => {
    expect(stayStatus({ booked: true, confirmation: "RJ-48213" })).toMatchObject({ label: "Booked · RJ-48213", booked: true });
    expect(stayStatus({ booked: true })).toMatchObject({ label: "Booked", booked: true });
    expect(stayStatus({ booked: false })).toMatchObject({ label: "Needs booking", booked: false });
    expect(stayStatus(undefined)).toMatchObject({ label: "Needs booking", booked: false });
  });
  it("uses the stay's own photo, else the listed hotel's", () => {
    expect(stayPhoto({ title: "Anything", image: "own.jpg", photo: "" })).toBe("own.jpg");
    expect(stayPhoto({ title: "Pink Courtyard Haveli", image: "", photo: "" })).toMatch(/jaipur-haveli/);
    expect(stayPhoto({ title: "Unlisted Inn", image: "", photo: "" })).toBeUndefined();
  });
});
