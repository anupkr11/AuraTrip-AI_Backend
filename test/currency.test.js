import test from "node:test";
import assert from "node:assert/strict";
import {
  currencies,
  parseRates,
  currencyInstruction,
} from "../src/currency.js";
import { runTravelPipeline } from "../src/graph/travelGraph.js";
test("rate feed is dated and complete", () => {
  const xml =
    "<Cube time='2026-02-27'>" +
    currencies
      .slice(1)
      .filter((c) => c !== "EUR")
      .map((c) => "<Cube currency='" + c + "' rate='2.3'/>")
      .join("") +
    "<Cube currency='INR' rate='99.2'/></Cube>";
  assert.deepEqual(
    [parseRates(xml).rates.INR, parseRates(xml).rates.EUR],
    [99.2, 1],
  );
  assert.throws(() => parseRates(xml.replace("99.2", "0")));
});
test("all agent updates carry the selected currency", async () => {
  for (const key of ["GROQ_API_KEY", "TAVILY_API_KEY", "AVIATIONSTACK_API_KEY"])
    delete process.env[key];
  const updates = [];
  await runTravelPipeline("Paris", (_, s) => updates.push(s.currency), "GBP");
  assert.deepEqual(updates, Array(4).fill("GBP"));
  assert.match(currencyInstruction(), /INR/);
});
