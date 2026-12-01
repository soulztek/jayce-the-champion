import { it, expect } from "vitest";
import {
  buildMonth,
  clampShotText,
  cleanSecondsText,
  compareEntries,
  entryLabels,
  formatStopwatch,
  loadTracker,
  msToSeconds,
  parseSeconds,
  parseTracker,
  personalBests,
  saveTracker,
  sortEntries,
  spotDiffText,
  spotIds,
  spots,
  sprintDiffText,
  stopwatchZero,
  swElapsed,
  swStart,
  swStop,
  totals,
  TRACKER_KEY,
  type TrackerEntry,
} from "../src/tracker";

const all = (n: number) => Object.fromEntries(spotIds.map((id) => [id, n]));
const entry = (
  id: string,
  date: string,
  shots: TrackerEntry["shots"],
  sprints: TrackerEntry["sprints"] = {},
  savedAt = 0,
): TrackerEntry => ({ id, date, shots, sprints, savedAt });

it("tracks exactly the 11 requested shooting spots and 2 sprints", () => {
  expect(spots.map((s) => s.label)).toEqual([
    "Left corner 3",
    "Right corner 3",
    "Free throw line",
    "Left elbow",
    "Right elbow",
    "Top of the key",
    "Left mid-range corner",
    "Right mid-range corner",
    "Layup — right side",
    "Layup — left side",
    "Middle floater",
  ]);
  expect(new Set(spotIds).size).toBe(11);
});

it("clamps typed shot counts to whole numbers 0–10", () => {
  expect(clampShotText("")).toBe("");
  expect(clampShotText("7")).toBe("7");
  expect(clampShotText("15")).toBe("10");
  expect(clampShotText("99999")).toBe("10");
  expect(clampShotText("-3")).toBe("3");
  expect(clampShotText("4.7")).toBe("4");
  expect(clampShotText("abc")).toBe("");
  expect(clampShotText("0")).toBe("0");
});

it("cleans and validates sprint seconds as positive numbers", () => {
  expect(cleanSecondsText("-6.4")).toBe("6.4");
  expect(cleanSecondsText("6.4.5")).toBe("6.45");
  expect(cleanSecondsText("12.3456")).toBe("12.34");
  expect(cleanSecondsText("abc")).toBe("");
  expect(parseSeconds("")).toBeNull();
  expect(parseSeconds(" 31.2 ")).toBe(31.2);
  expect(parseSeconds("6.456")).toBe(6.46);
  expect(() => parseSeconds("0")).toThrow();
  expect(() => parseSeconds("0.")).toThrow();
  expect(() => parseSeconds(".")).toThrow();
  expect(() => parseSeconds("1000")).toThrow();
});

it("totals only count logged spots", () => {
  expect(totals({ shots: all(7) })).toEqual({
    made: 77,
    attempted: 110,
    spots: 11,
    pct: 70,
  });
  expect(totals({ shots: { freeThrow: 8, topKey: 6 } })).toEqual({
    made: 14,
    attempted: 20,
    spots: 2,
    pct: 70,
  });
  expect(totals({ shots: {} }).pct).toBe(0);
});

it("sorts newest date first, then newest saved", () => {
  const e = [
    entry("a", "2026-11-01", { topKey: 1 }),
    entry("b", "2026-12-01", { topKey: 1 }, {}, 1),
    entry("c", "2026-12-01", { topKey: 1 }, {}, 2),
  ];
  expect(sortEntries(e).map((x) => x.id)).toEqual(["c", "b", "a"]);
});

it("persists versioned data and drops invalid values on load", () => {
  expect(loadTracker()).toEqual({ entries: [], corrupt: false });
  const e = entry("a", "2026-12-01", { topKey: 9 }, { fullCourt: 6.4 });
  expect(saveTracker([e])).toBe(true);
  expect(JSON.parse(localStorage.getItem(TRACKER_KEY)!).version).toBe(1);
  expect(loadTracker().entries).toEqual([e]);
  const dirty = {
    version: 1,
    entries: [
      {
        id: "x",
        date: "2026-12-01",
        shots: { topKey: 11, freeThrow: 3.5, leftElbow: 4, bogus: 5 },
        sprints: { fullCourt: -2, suicide: 30 },
      },
      { id: "y", date: "2026-02-31", shots: { topKey: 1 }, sprints: {} },
      { id: "z", date: "2026-12-01", shots: {}, sprints: {} },
      { id: "x", date: "2026-12-02", shots: { topKey: 1 }, sprints: {} },
    ],
  };
  const parsed = parseTracker(JSON.stringify(dirty)).entries;
  expect(parsed).toHaveLength(1);
  expect(parsed[0].shots).toEqual({ leftElbow: 4 });
  expect(parsed[0].sprints).toEqual({ suicide: 30 });
  localStorage.setItem(TRACKER_KEY, "not json");
  expect(loadTracker().corrupt).toBe(true);
  expect(localStorage.getItem(TRACKER_KEY)).toBe("not json");
});

it("computes personal bests (best day needs 3+ spots; fastest sprints)", () => {
  expect(personalBests([]).bestDay).toBeNull();
  const b = personalBests([
    entry("1", "2026-11-01", { topKey: 10 }, { fullCourt: 7, suicide: 33 }),
    entry(
      "2",
      "2026-11-02",
      { topKey: 6, freeThrow: 7, leftElbow: 8 },
      { fullCourt: 6.4 },
    ),
    entry(
      "3",
      "2026-11-03",
      { topKey: 4, freeThrow: 4, leftElbow: 4 },
      { suicide: 31.2 },
    ),
  ]);
  expect(b.sessions).toBe(3);
  expect(b.bestDay).toMatchObject({
    pct: 70,
    made: 21,
    attempted: 30,
    date: "2026-11-02",
  });
  expect(b.bestSpot).toMatchObject({
    id: "topKey",
    made: 10,
    date: "2026-11-01",
  });
  expect(b.fullCourt).toEqual({ seconds: 6.4, date: "2026-11-02" });
  expect(b.suicide).toEqual({ seconds: 31.2, date: "2026-11-03" });
});

it("stopwatch uses elapsed clock math, not tick counts", () => {
  let s = swStart(stopwatchZero, 1000);
  expect(swStart(s, 5000)).toBe(s); // already running
  expect(swElapsed(s, 13437)).toBe(12437); // survives throttled timers
  s = swStop(s, 13437);
  expect(s).toEqual({ startedAt: null, accumulated: 12437 });
  expect(swElapsed(s, 99999)).toBe(12437); // stopped time is frozen
  s = swStart(s, 20000); // resume
  expect(swElapsed(s, 21000)).toBe(13437);
  expect(msToSeconds(12437)).toBe(12.4);
  expect(msToSeconds(12450)).toBe(12.5);
  expect(formatStopwatch(12000)).toBe("12.0");
  expect(formatStopwatch(0)).toBe("0.0");
  expect(swElapsed(swStart(stopwatchZero, 500), 100)).toBe(0); // never negative
});

it("maps entries onto a Sunday-first month grid", () => {
  const e = [
    entry("a", "2026-12-01", { topKey: 1 }),
    entry("b", "2026-12-01", { topKey: 2 }),
    entry("c", "2026-12-15", { topKey: 3 }),
  ];
  const cells = buildMonth(2026, 11, e, "2026-12-10");
  // Dec 1, 2026 is a Tuesday -> 2 leading blanks
  expect(cells.slice(0, 2)).toEqual([null, null]);
  expect(cells).toHaveLength(2 + 31);
  const day = (d: number) => cells.find((c) => c?.day === d)!;
  expect(day(1)).toMatchObject({
    date: "2026-12-01",
    count: 2,
    isToday: false,
    isFuture: false,
  });
  expect(day(15).count).toBe(1);
  expect(day(2).count).toBe(0);
  expect(day(10).isToday).toBe(true);
  expect(day(11).isFuture).toBe(true);
  expect(day(9).isFuture).toBe(false);
  // February leap handling
  expect(buildMonth(2028, 1, [], "2030-01-01").filter(Boolean)).toHaveLength(
    29,
  );
});

it("compares two entries spot by spot with sprint verdicts", () => {
  const a = entry(
    "a",
    "2026-11-01",
    { freeThrow: 6, topKey: 5, leftElbow: 8 },
    { fullCourt: 6.8, suicide: 34.2 },
  );
  const b = entry(
    "b",
    "2026-12-01",
    { freeThrow: 8, topKey: 5, leftElbow: 7, floater: 4 },
    { fullCourt: 6.9, suicide: 31.8 },
  );
  const c = compareEntries(a, b);
  const d = (id: string) => c.spots.find((s) => s.id === id)!;
  expect(spotDiffText(d("freeThrow"))).toBe("6/10 → 8/10 (+2)");
  expect(spotDiffText(d("topKey"))).toBe("5/10 → 5/10 (±0)");
  expect(spotDiffText(d("leftElbow"))).toBe("8/10 → 7/10 (−1)");
  expect(spotDiffText(d("floater"))).toBe("— → 4/10");
  expect(spotDiffText(d("leftCorner3"))).toBe("— → —");
  expect(c.spots).toHaveLength(11);
  expect(c.totalA).toMatchObject({ made: 19, attempted: 30 });
  expect(c.totalB).toMatchObject({ made: 24, attempted: 40 });
  expect(c.pctDelta).toBe(60 - 63);
  expect(c.sameSpots).toBe(false);
  expect(sprintDiffText(c.sprints[1])).toBe("34.2s → 31.8s (−2.4s faster)");
  expect(c.sprints[1].verdict).toBe("faster");
  expect(c.sprints[0].verdict).toBe("slower");
  expect(sprintDiffText(c.sprints[0])).toBe("6.8s → 6.9s (+0.1s slower)");
  expect(compareEntries(a, a).sameSpots).toBe(true);
  expect(compareEntries(a, a).sprints[0].verdict).toBe("same");
  expect(
    sprintDiffText(
      compareEntries(
        entry("x", "2026-01-01", { topKey: 1 }),
        entry("y", "2026-01-02", { topKey: 1 }, { suicide: 30 }),
      ).sprints[1],
    ),
  ).toBe("— → 30s");
});

it("labels same-day sessions so they can be told apart", () => {
  const e = [
    entry("a", "2026-12-01", { topKey: 1 }, {}, 1),
    entry("b", "2026-12-01", { topKey: 1 }, {}, 2),
    entry("c", "2026-11-30", { topKey: 1 }),
  ];
  const l = entryLabels(e);
  expect(l.get("a")).toMatch(/#1$/);
  expect(l.get("b")).toMatch(/#2$/);
  expect(l.get("c")).not.toMatch(/#/);
});
