import { it, expect } from "vitest";
import {
  scorerMinutes,
  scorerSections,
  scorerTaskIds,
  workoutMeta,
} from "../src/workouts";
it("builds a 45-minute scorer plan with unique Make-5 tasks", () => {
  expect(scorerMinutes).toBe(45);
  expect(scorerSections.map((s) => s.minutes)).toEqual([5, 10, 8, 8, 10, 4]);
  expect(scorerSections.map((s) => s.title)).toEqual([
    "Warm up",
    "Catch & shoot",
    "Catch & drive",
    "3 attacking handles",
    "3 pull-up jumpers",
    "Free throws",
  ]);
  expect(scorerTaskIds).toHaveLength(24);
  expect(new Set(scorerTaskIds).size).toBe(24);
  expect(workoutMeta.scorer.label).toBe("45-Min Scorer");
});
it("reuses only existing crossover and in-and-out demos, with no invented links", () => {
  const demoIds = scorerSections.flatMap((section) => [
    ...(section.demoIds ?? []),
    ...(section.moves ?? []).flatMap((move) => move.demoIds ?? []),
  ]);
  expect(demoIds).toEqual([
    "form-shot",
    "warmup-dribble",
    "crossover-layup-right",
    "crossover-layup-left",
    "in-and-out-layup-right",
    "in-and-out-layup-left",
    "crossover-pullup-right",
    "crossover-pullup-left",
  ]);
  const between = scorerSections
    .flatMap((section) => section.moves ?? [])
    .find((move) => move.name === "Between the legs");
  const hesitation = scorerSections
    .flatMap((section) => section.moves ?? [])
    .find((move) => move.name === "Hesitation pull-up");
  expect(between?.demoIds).toBeUndefined();
  expect(hesitation?.demoIds).toBeUndefined();
});
