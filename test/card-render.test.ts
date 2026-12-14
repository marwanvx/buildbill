// Task m3-report 4.1: the chosen card renderer must load and render on every OS and node version of the CI matrix.
import { expect, it } from "vitest";
import { CARD_SIZE, renderTakumi } from "../tools/card-bench/card.ts";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

it("writes a 1200x630 PNG with @takumi-rs/core", async () => {
  const png = await renderTakumi();
  expect(png.subarray(0, 8)).toEqual(SIGNATURE);
  expect(png.readUInt32BE(16)).toBe(CARD_SIZE.width);
  expect(png.readUInt32BE(20)).toBe(CARD_SIZE.height);
}, 30_000);
