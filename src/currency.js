import axios from "axios";

export const currencies = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "AUD",
  "CAD",
  "SGD",
  "THB",
  "CHF",
];
export function parseRates(xml) {
  const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
  const rates = { EUR: 1 };
  for (const [, code, value] of xml.matchAll(
    /currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g,
  )) {
    if (Number.isFinite(+value) && +value > 0) rates[code] = +value;
  }
  if (
    !Number.isFinite(Date.parse(date)) ||
    !currencies.every((code) => rates[code])
  )
    throw Error("Incomplete reference rates");
  return { date, rates };
}

let snapshot,
  expires = 0,
  pending;
export async function getRates() {
  if (Date.now() >= expires) {
    pending ??= axios
      .get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", {
        timeout: 6000,
        maxContentLength: 65536,
      })
      .then(({ data }) => {
        snapshot = parseRates(data);
        expires = Date.now() + 3600000;
      })
      .catch(() => {
        expires = Date.now() + 60000;
      })
      .finally(() => {
        pending = null;
      });
    await pending;
  }
  if (!snapshot || Date.now() - Date.parse(snapshot.date) > 7 * 86400000)
    return null;
  return snapshot;
}
export async function rates(req, res) {
  const snapshot = await getRates();
  if (!snapshot)
    return res.status(503).json({ error: "Reference rates unavailable" });
  res.set("Cache-Control", "public, max-age=3600").json(snapshot);
}
