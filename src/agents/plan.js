// Extract only explicit constraints. Leave free-form dates and per-person pricing to the planner.
export function constraints(query, currency) {
  const q = query.toLowerCase().replace(/[‑–]/g, "-");
  const words = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
  ];
  const count = (s) => (s ? Number(s) || words.indexOf(s) : undefined);
  const days = count(
    q.match(
      /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen)[ -]+days?\b/,
    )?.[1],
  );
  const people = /\b(children|child|kids?|infants?)\b/.test(q)
    ? undefined
    : count(
        q.match(
          /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten) (?:adults?|travell?ers?|people|persons?)\b/,
        )?.[1] ||
          q.match(
            /\bfor (\d{1,2}|one|two|three|four|five|six)\b(?![ -](?:days?|nights?|weeks?))/,
          )?.[1],
      );
  const route = query.match(/\b([A-Z]{3})\s*(?:->|→|to|-)\s*([A-Z]{3})\b/);
  const localOnly =
    !route &&
    !/\bfrom\b|\b(?:flight|airfare|rail|train|road trip|drive|bus|intercity|round.trip|multi.city|cruise)s?\b|→|->|\b[a-z]{3,}\s+to\s+[a-z]{3,}/.test(
      q.replace(
        /(?:trip|travel|visit|holiday|vacation|getaway|going) to /g,
        "",
      ),
    );
  const skipTravel =
    /\b(?:no|excluding|exclude|without|except)\s+(?:return |round.trip |international |domestic )?(?:flights?|airfare)\b/.test(
      q,
    );
  const includeFlights =
    !skipTravel &&
    /\b(?:including|with|include|plus)\s+(?:return |round.trip |international |domestic )?flights?\b/.test(
      q,
    );
  const price = q.match(
    /(?:under|within|budget(?: of)?|up to|max(?:imum)?|below)\s*[:=]?\s*(₹|inr|rs\.?|usd|\$|eur|€|gbp|£)?\s*([\d,]+(?:\.\d+)?)\s*(lakhs?|l|k)?\b/,
  );
  let cap, foreignCap;
  if (
    price &&
    !/per (?:day|person|night|adult|head)|daily budget|each\b/.test(q)
  ) {
    const unit =
      { "₹": "INR", rs: "INR", "rs.": "INR", $: "USD", "€": "EUR", "£": "GBP" }[
        price[1]
      ] ||
      price[1]?.toUpperCase() ||
      currency;
    const amount =
      Number(price[2].replaceAll(",", "")) *
      (price[3] === "k" ? 1000 : price[3] ? 100000 : 1);
    if (unit === currency && amount > 0 && Number.isSafeInteger(amount))
      cap = amount;
    else if (unit !== currency && amount > 0 && Number.isSafeInteger(amount))
      foreignCap = { amount, unit };
  }
  function time(pattern) {
    const match = q.match(pattern);
    if (!match) return;
    if (match[1] === "noon") return 720;
    const [, , hour, minute, period] = match;
    if (
      (!period && !minute) ||
      +minute > 59 ||
      +hour > 23 ||
      (period && +hour > 12)
    )
      return;
    return (
      (period ? (+hour % 12) + (period === "pm" ? 12 : 0) : +hour) * 60 +
      Number(minute || 0)
    );
  }
  const arrival = time(
    /\b(?:arrive|arrival|land|landing)(?: at| by)?\s*(?:(noon)|(\d{1,2})(?::(\d\d))?\s*(am|pm)?)/,
  );
  const departure = time(
    /\b(?:leave|depart|departure)(?: at| by)?\s*(?:(noon)|(\d{1,2})(?::(\d\d))?\s*(am|pm)?)/,
  );
  return {
    days,
    people,
    cap,
    foreignCap,
    skipTravel,
    includeFlights,
    arrival,
    departure,
    localOnly,
    route: route?.slice(1),
    noShopping: /\b(?:no|avoid|without) shopping\b/.test(q),
    noNightlife: /\b(?:no|avoid|without) nightlife\b/.test(q),
    vegetarian: /\bvegetarian\b/.test(q),
    requireRoom:
      !/(?:no hotel|free stay|staying with|without (?:lodging|hotel)|exclude.*(?:hotel|lodging)|already booked|own accommodation|overnight (?:bus|train)|camping)/.test(
        q,
      ),
    requireMeals:
      !/(?:no meals|exclude.*(?:meal|food)|all.inclusive|fasting|free food)/.test(
        q,
      ),
  };
}
function check(ok, message) {
  if (!ok) throw new Error(message);
}
function cost(n) {
  return Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
}
function phrase(s) {
  return (
    typeof s === "string" &&
    s.trim().length > 0 &&
    s.length <= 450 &&
    !/https?:|[\r\n<>]|\bHotel [ABC]\b|\b(?:flight )?[A-Z]{2}[-‑]\d{2,4}\b/.test(
      s,
    )
  );
}
export function clock(minutes) {
  return [Math.floor(minutes / 60), minutes % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function normalizeDay(d, i, count, rules) {
  if (!Array.isArray(d?.stops)) return d;
  const from = i === 0 ? rules.arrival : undefined;
  const until = i === count - 1 ? rules.departure : undefined;
  const stops = new Map();
  const airport =
    rules.includeFlights && until != null ? Math.max(0, until - 240) : null;
  for (const item of d.stops) {
    if (typeof item !== "string") continue;
    const m = item.trim().match(/^([0-2]?\d):([0-5]\d)[\s:–—-]+(.+)$/);
    if (!m) continue;
    const time = Number(m[1]) * 60 + Number(m[2]);
    if (time >= 1440 || time < from || time > until) continue;
    if (rules.includeFlights && from != null && time < from + 120) continue;
    let action = m[3].replace(/^(?:\d\d:\d\d[\s:–—-]+)+/, "").trim();
    if (time >= 720 && time < 960)
      action = action.replace(/\bbreakfast\b/i, "Lunch");
    if (
      rules.localOnly &&
      /\b(?:airport|flight|fly home|boarding)\b/i.test(action)
    )
      continue;
    if (rules.noShopping && /\bshopping\b/i.test(action)) continue;
    if (
      rules.noNightlife &&
      /\b(?:nightlife|clubbing|nightclub|pub crawl)\b/i.test(action)
    )
      continue;
    if (
      rules.vegetarian &&
      /\b(?:chicken|seafood|beef|pork|mutton|steak|fish)\b/i.test(action)
    )
      continue;
    if (
      airport != null &&
      (time >= airport ||
        /\b(?:airport|flight|fly|departure|security check|boarding)\b/i.test(
          action,
        ))
    )
      continue;
    if (
      from != null &&
      time > from &&
      /\b(?:arrival|arrive at the airport)\b/i.test(action)
    )
      continue;
    if (
      until != null &&
      time < until &&
      /\b(?:depart(?:ure)? flight|flight (?:back|home)|fly home|return flight)\b/i.test(
        action,
      )
    )
      continue;
    if (!stops.has(time)) stops.set(time, action);
  }
  if (from != null)
    stops.set(from, "Arrival · allow time for transfers and check-in");
  if (airport != null && airport > 0 && (from == null || airport > from))
    stops.set(
      airport,
      "Allow a transfer and check-in buffer. Adjust for airport distance and your airline’s cutoff.",
    );
  if (until != null)
    stops.set(until, "Departure · confirm your return schedule");
  return {
    ...d,
    stops: [...stops]
      .sort(([a], [b]) => a - b)
      .map(([t, action]) => clock(t) + " " + action),
  };
}

export function validate(plan, rules) {
  check(
    plan && Array.isArray(plan.days) && plan.days.length > 0,
    "Include a non-empty days array.",
  );
  plan = {
    ...plan,
    days: plan.days.map((day, i) =>
      normalizeDay(day, i, plan.days.length, rules),
    ),
  };
  check(
    !rules.days || plan.days.length === rules.days,
    "Return exactly " + rules.days + " days.",
  );
  check(
    Number.isInteger(plan.party) &&
      plan.party > 0 &&
      (!rules.people || rules.people === plan.party),
    "Use the requested party size.",
  );
  check(
    [plan.destination, plan.stay, plan.transport, plan.tip].every(phrase),
    "Include destination, stay, transport and tip. No invented flight numbers, hotel placeholders or links.",
  );
  if (rules.localOnly || rules.skipTravel)
    plan = {
      ...plan,
      travelCost: 0,
      transport:
        "Start and finish in the destination. Only local transport is included.",
    };
  if (rules.route && rules.includeFlights)
    plan.transport =
      "Round-trip airfare estimate for " +
      rules.route.join(" → ") +
      ". Confirm both legs with the airline.";
  check(
    cost(plan.travelCost) && (!rules.includeFlights || plan.travelCost > 0),
    "Include whole-party return transport cost when requested.",
  );

  check(
    plan.budget === null || cost(plan.budget),
    "Budget must be an integer or null.",
  );
  for (const [i, d] of plan.days.entries()) {
    check(
      phrase(d?.area) && Array.isArray(d.stops) && d.stops.length,
      "Day " + (i + 1) + " needs an area and timed stops.",
    );
    check(
      [d.room, d.meals, d.rides, d.entries].every(cost),
      "Use whole nonnegative costs for room, meals, rides and entries every day.",
    );
    let last = -1;
    for (const stop of d.stops) {
      check(
        phrase(stop) && /^(?:[01]\d|2[0-3]):[0-5]\d\s/.test(stop),
        "Each stop must be a string starting HH:MM followed by a space.",
      );
      const time = Number(stop.slice(0, 2)) * 60 + Number(stop.slice(3, 5));
      check(time > last, "Put stops in increasing time order.");
      check(
        i !== 0 || rules.arrival == null || time >= rules.arrival,
        "Start day 1 at or after the stated arrival time.",
      );
      check(
        i !== plan.days.length - 1 ||
          rules.departure == null ||
          time <= rules.departure,
        "Finish the last day by the stated departure time.",
      );
      last = time;
    }
  }
  check(
    plan.days.some((d) => d.stops.length >= 2),
    "Include detailed daily activities within the requested hours.",
  );
  if (rules.requireMeals)
    check(
      plan.days.some((d) => d.meals > 0),
      "Include realistic meal costs for the whole party.",
    );
  if (rules.requireRoom && plan.days.length > 1)
    check(
      plan.days.slice(0, -1).every((d) => d.room > 0),
      "Include realistic hotel costs before checkout.",
    );
  // The checkout day cannot add an extra hotel night.
  return {
    ...plan,
    budget: rules.foreignCap ? null : (rules.cap ?? (plan.budget || null)),
    days: plan.days.map((d, i) => ({
      ...d,
      room: i === plan.days.length - 1 ? 0 : d.room,
    })),
  };
}

export function convertCosts(plan, target, fx, foreignCap) {
  if (foreignCap) {
    const ratio = fx?.rates?.[target] / fx?.rates?.[foreignCap.unit];
    plan = {
      ...plan,
      budget: Number.isFinite(ratio)
        ? Math.round(foreignCap.amount * ratio)
        : null,
    };
  }
  const source = plan.costCurrency;
  if (source === target) return plan;
  const ratio = fx?.rates?.[target] / fx?.rates?.[source];
  check(
    Number.isFinite(ratio) && ratio > 0,
    "Choose a supported ISO code for costCurrency.",
  );
  // Round each displayed component once, then sum those exact components.
  const convert = (n) => Math.round(n * ratio);
  return {
    ...plan,
    costCurrency: target,
    conversionDate: fx.date,
    travelCost: convert(plan.travelCost),
    days: plan.days.map((d) => ({
      ...d,
      room: convert(d.room),
      meals: convert(d.meals),
      rides: convert(d.rides),
      entries: convert(d.entries),
    })),
  };
}

export function totals(plan) {
  const days = plan.days.map((d) => d.room + d.meals + d.rides + d.entries);
  const overall = days.reduce((sum, x) => sum + x, plan.travelCost);
  return {
    days,
    overall,
    balance: plan.budget == null ? null : plan.budget - overall,
  };
}
export function render(plan, currency, flightResults) {
  const { days, overall, balance } = totals(plan);
  const fmt = (n) =>
    currency + " " + n.toLocaleString(currency === "INR" ? "en-IN" : "en-US");
  const clean = (s) => s.replace(/[\[\]*|_]/g, "").trim();
  const itinerary = plan.days
    .map((d, i) =>
      [
        "### Day " + (i + 1) + " · " + clean(d.area),
        ...d.stops.map(
          (s) => "- **" + s.slice(0, 5) + "** " + clean(s.slice(6)),
        ),
        "",
        "**Day estimate · " + fmt(days[i]) + "**",
      ].join("\n"),
    )
    .join("\n\n");
  const fixed = plan.travelCost + plan.days.reduce((sum, d) => sum + d.room, 0);
  const remaining = plan.budget == null ? null : plan.budget - fixed;
  const target =
    remaining == null
      ? ""
      : remaining <= 0
        ? "Travel and accommodation alone use the full budget or more. Consider changing your dates or stay."
        : "After lodging and long-distance travel, aim for **" +
          fmt(Math.floor(remaining / days.length)) +
          " per day** across the group for meals, local rides and activities.";
  const summary = [
    "## " +
      clean(plan.destination) +
      " · " +
      days.length +
      " " +
      (days.length === 1 ? "day" : "days") +
      " · " +
      plan.party +
      " " +
      (plan.party === 1 ? "traveller" : "travellers"),
    "**Estimated group total · " + fmt(overall) + "**",
    balance === null
      ? ""
      : balance === 0
        ? "At your budget of " + fmt(plan.budget) + "."
        : "**" +
          fmt(Math.abs(balance)) +
          (balance < 0 ? " over" : " below") +
          " your " +
          fmt(plan.budget) +
          " budget.**",
    target,
    "**Getting there** — " + clean(plan.transport),
    "**Where to stay** — " + clean(plan.stay),
    "**Save money** — " + clean(plan.tip),
    itinerary,
    "## Estimated costs for the group",
    [
      "| Day | Stay | Meals | Local rides | Entry & activities | Total |",
      "|---|---:|---:|---:|---:|---:|",
      ...plan.days.map(
        (d, i) =>
          "| " +
          (i + 1) +
          " | " +
          [d.room, d.meals, d.rides, d.entries, days[i]].map(fmt).join(" | ") +
          " |",
      ),
    ].join("\n"),
    plan.travelCost
      ? "Travel to and from the destination · " + fmt(plan.travelCost)
      : "Travel to and from the destination excluded.",
    "**Group total · " + fmt(overall) + "**",
    plan.conversionDate
      ? "Local estimates converted with ECB rates dated " +
        plan.conversionDate +
        "."
      : "",
    flightResults.includes("Airline:")
      ? "Flight lookup covers route records only. Confirm fares and schedules for your dates."
      : "No live flight schedule was verified.",
    "Times and prices are estimates. Check availability and opening hours before booking.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { itinerary, summary };
}
