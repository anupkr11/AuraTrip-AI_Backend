import express from "express";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { protect } from "../middleware/authMiddleware.js";
import { User } from "../models/User.js";
import {
  check,
  label,
  policy,
  evaluate,
  replay,
  retrieve,
  suggest,
} from "./policy.js";

const Mixed = mongoose.Schema.Types.Mixed;
const Office = mongoose.model(
  "TravelOffice",
  new mongoose.Schema(
    {
      name: String,
      members: [{ uid: String, name: String, role: String }],
      rules: Mixed,
      mode: String,
      trips: [Mixed],
      log: [Mixed],
    },
    { optimisticConcurrency: true, timestamps: true },
  ),
);

const router = express.Router();
router.use(
  (req, res, next) =>
    process.env.JWT_SECRET && process.env.JWT_SECRET !== "fallback_secret"
      ? next()
      : res.status(503).json({ error: "Configure JWT_SECRET for operations" }),
  protect,
  (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Sign in required" });
    req.uid = String(req.user._id);
    next();
  },
);

function route(method, path, action) {
  router[method](path, async (req, res, next) => {
    try {
      let office, role;
      if (req.params.id) {
        check(
          mongoose.isObjectIdOrHexString(req.params.id),
          "Invalid workspace",
        );
        office = await Office.findOne({
          _id: req.params.id,
          "members.uid": req.uid,
        });
        check(office, "Workspace not found", 404);
        role = office.members.find((m) => m.uid === req.uid).role;
      }
      const result = await action(req, office, role);
      if (result instanceof Office) {
        if (result.isModified()) {
          result.markModified("trips");
          await result.save();
        }
        const view = result.toObject();
        if (role === "employee") {
          view.trips = view.trips.filter((t) => t.owner === req.uid);
          view.members = [];
          view.log = [];
        }
        res.json(view);
      } else res.json(result);
    } catch (e) {
      if (e.name === "VersionError")
        return res
          .status(409)
          .json({ error: "Workspace changed. Refresh and retry." });
      if (e.http) return res.status(e.http).json({ error: e.message });
      console.error("Operations failure", e.name);
      res.status(500).json({ error: "Workspace unavailable" });
    }
  });
}
function allow(ok) {
  check(ok, "Insufficient permissions", 403);
}
function log(o, r, event) {
  o.log.unshift({ actor: r.user.username, event, at: new Date() });
  if (o.log.length > 200) o.log.pop();
}
route("get", "/", (r) =>
  Office.find({ "members.uid": r.uid }).select("name").lean(),
);
route(
  "post",
  "/",
  (r) =>
    new Office({
      name: label(r.body.name),
      members: [{ uid: r.uid, name: r.user.username, role: "admin" }],
      mode: "assisted",
      rules: { nightly: 3000, threshold: 25000, pages: [], version: 1 },
    }),
);
route("get", "/:id", (r, o) => o);
route("post", "/:id/member", async (r, o, role) => {
  allow(role === "admin");
  const { username, access } = r.body;
  check(["manager", "employee"].includes(access));
  const user = await User.findOne({ username: label(username) });
  check(user, "Registered username not found");
  const uid = String(user._id);
  check(uid !== r.uid, "Cannot change owner");
  o.members = o.members.filter((m) => m.uid !== uid);
  o.members.push({ uid, name: user.username, role: access });
  log(o, r, user.username + " added as " + access);
  return o;
});
route("post", "/:id/config", (r, o, role) => {
  allow(role === "admin");
  check(["assisted", "automated", "shadow"].includes(r.body.mode));
  check(r.body.version === o.rules.version, "Refresh the current policy", 409);
  o.mode = r.body.mode;
  o.rules = { ...policy(r.body), version: o.rules.version + 1 };
  log(o, r, "Published policy v" + o.rules.version + " · " + o.mode);
  return o;
});
route("post", "/:id/search", async (r, o) => {
  const question = label(r.body.question, 350);
  const sources = retrieve(o.rules.pages, question);
  const answer =
    sources.length && r.body.ai
      ? await suggest(
          "Answer only from provided excerpts. Cite page numbers. If unsupported say unknown.",
          { question, sources },
        )
      : null;
  return { sources, answer };
});
route("post", "/:id/map", async (r, o, role) => {
  allow(role !== "employee");
  const headers = r.body.headers;
  check(Array.isArray(headers) && headers.length <= 40);
  const raw = await suggest(
    "Return only JSON mapping destination, nights, nightly (hotel rate), fare (transport), decision to exact input headers or empty strings.",
    headers.map((h) => label(h)),
  );
  try {
    const parsed = JSON.parse(raw);
    return Object.fromEntries(
      ["destination", "nights", "nightly", "fare", "decision"].map((k) => [
        k,
        headers.includes(parsed[k]) ? parsed[k] : "",
      ]),
    );
  } catch {
    check(false, "Check mapping manually", 502);
  }
});
route("post", "/:id/replay", (r, o, role) => {
  allow(role !== "employee");
  return { ...replay(r.body.rows, o.rules), version: o.rules.version };
});
route("post", "/:id/trips", (r, o) => {
  check(o.mode !== "shadow", "Shadow mode allows evaluation only");
  check(o.trips.length < 500, "Pilot workspace is full");
  const trip = evaluate(r.body, o.rules);
  const status =
    o.mode === "automated" && !trip.flags.length ? "approved" : "pending";
  const id = randomUUID();
  o.trips.unshift({
    ...trip,
    id,
    owner: r.uid,
    traveler: r.user.username,
    version: o.rules.version,
    status,
    created: new Date(),
    history: [],
  });
  log(o, r, "Submitted " + id + " · " + status);
  return o;
});
route("post", "/:id/decision", (r, o, role) => {
  allow(role !== "employee");
  check(o.mode !== "shadow", "Shadow mode is read-only");
  const t = o.trips.find((t) => t.id === r.body.id);
  check(t?.status === "pending", "Request is no longer pending", 409);
  allow(t.owner !== r.uid);
  check(["approved", "rejected"].includes(r.body.status));
  t.status = r.body.status;
  t.reviewer = r.user.username;
  t.reason = label(r.body.reason, 250);
  log(o, r, t.status + " " + t.id);
  return o;
});
route("post", "/:id/disruption", (r, o, role) => {
  allow(role !== "employee");
  check(o.mode !== "shadow", "Shadow mode is read-only");
  const destination = label(r.body.destination, 60);
  const affected = o.trips.filter(
    (t) =>
      t.status === "approved" &&
      t.destination.toLowerCase() === destination.toLowerCase(),
  );
  check(affected.length, "No approved trips for this city");
  for (const t of affected) {
    check(t.history.length < 10, "Revision limit reached");
    const revised = evaluate(
      {
        ...t,
        nights: t.nights + 1,
        nightly: Math.min(t.nightly, o.rules.nightly),
      },
      o.rules,
    );
    t.history.push({ ...t, history: undefined });
    Object.assign(t, revised, {
      version: o.rules.version,
      status: "pending",
      reviewer: null,
      reason: null,
      incident:
        "Simulated overnight delay · review extra night and capped rate",
    });
  }
  log(
    o,
    r,
    "Overnight delay in " + destination + " · " + affected.length + " reopened",
  );
  return o;
});
export default router;
