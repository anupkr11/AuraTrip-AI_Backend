import test from "node:test";
import assert from "node:assert/strict";
import {
  constraints,
  validate,
  render,
  totals,
  convertCosts,
} from "../src/agents/plan.js";
const rules = constraints(
  "DEL to BOM for 3 days, 2 nights, 2 adults under INR 25000 total including return flights. Vegetarian food, architecture, no nightlife. Arrive 2pm, leave 5pm.",
  "INR",
);
const day = {
  area: "Fort",
  room: 2500,
  meals: 1200,
  rides: 650,
  entries: 300,
  stops: [
    "10:00 Walk through Fort",
    "15:00 Heritage tour",
    "19:30 Vegetarian dinner",
  ],
};
function draft() {
  return {
    party: 2,
    destination: "Mumbai",
    budget: null,
    stay: "South Mumbai guesthouse",
    transport: "Return air travel",
    travelCost: 12000,
    tip: "Use local rail",
    days: [
      day,
      day,
      {
        ...day,
        stops: ["09:00 Breakfast", "12:30 Flight to Delhi", "19:00 Late visit"],
      },
    ],
  };
}
test("reconciles each day, excludes checkout night, applies group budget and fixed transport only once", () => {
  const plan = validate(draft(), rules);
  assert.deepEqual(totals(plan), {
    days: [4650, 4650, 2150],
    overall: 23450,
    balance: 1550,
  });
  const text = render(plan, "INR", "").summary;
  assert.match(text, /INR 1,550 below/);
  assert.match(text, /INR 2,666 per day/);
  assert.ok(!text.includes("Flight to Delhi") && !text.includes("Late visit"));
  assert.match(plan.days[0].stops[0], /^14:00/);
  assert.match(plan.days.at(-1).stops.at(-1), /^17:00/);
  assert.match(plan.days.at(-1).stops.at(-2), /^13:00/);
  assert.match(
    render(validate({ ...draft(), travelCost: 15000 }, rules), "INR", "")
      .summary,
    /INR 1,450 over/,
  );
});
test("honours explicit exclusions and durations, rejects partial and placeholder plans", () => {
  const r = constraints(
    "three days for two under ₹2L excluding flights. Arrive at noon. No shopping.",
    "INR",
  );
  assert.deepEqual(
    [r.days, r.people, r.cap, r.skipTravel, r.arrival],
    [3, 2, 200000, true, 720],
  );
  assert.equal(validate(draft(), r).travelCost, 0);
  for (const invalid of [
    null,
    {},
    { ...draft(), days: [day] },
    { ...draft(), stay: "Hotel A" },
    { ...draft(), party: 1 },
    { ...draft(), travelCost: 0 },
    { ...draft(), days: [day, { ...day, meals: -1 }, day] },
  ])
    assert.throws(() => validate(invalid, rules));
  const plan = validate(
    {
      ...draft(),
      travelCost: 0,
      days: [day, { ...day, stops: ["10:00 Shopping", "12:00 Lunch"] }, day],
    },
    r,
  );
  assert.doesNotMatch(render(plan, "INR", "").summary, /Shopping/);
});
test("does not apply group cap logic to a daily or foreign budget", () => {
  assert.equal(constraints("under USD 100", "INR").cap, undefined);
  assert.equal(constraints("budget ₹2000 per person", "INR").cap, undefined);
  assert.equal(constraints("for 5 days", "INR").people, undefined);
});

test("convert local prices before summing and preserve the selected budget", () => {
  const eur = {
    ...validate(draft(), rules),
    costCurrency: "EUR",
    travelCost: 120,
    days: [{ ...day, room: 90, meals: 45, rides: 12, entries: 10 }],
  };
  const fx = { date: "2026-01-01", rates: { EUR: 1, INR: 100, USD: 2 } };
  const p = convertCosts(eur, "INR", fx);
  assert.equal(totals(p).overall, 27700);
  assert.equal(p.budget, 25000);
  assert.equal(totals(p).balance, -2700);
  assert.equal(
    convertCosts(eur, "INR", fx, { unit: "USD", amount: 600 }).budget,
    30000,
  );
  assert.throws(() => convertCosts(eur, "INR", null));
});
test("do not add a fabricated origin to a destination-only request", () => {
  const request = constraints(
    "Plan a three day Paris trip for two with hotels, meals and daily costs.",
    "INR",
  );
  const plan = validate(
    { ...draft(), destination: "Paris", transport: "Flight from Delhi" },
    request,
  );
  assert.equal(plan.travelCost, 0);
  assert.doesNotMatch(plan.transport, /Delhi/);
});
