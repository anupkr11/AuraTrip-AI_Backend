import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import { User } from "../src/models/User.js";
import routes from "../src/ops/routes.js";
import { replay, retrieve } from "../src/ops/policy.js";
import { runTravelPipeline } from "../src/graph/travelGraph.js";

const trip = { destination: "Pune", nights: 2, nightly: 3000, fare: 19000 };
test("shadow report isolates malformed rows and compares only known labels", () => {
  const report = replay(
    [
      { ...trip, decision: "clear" },
      { ...trip, nightly: 3100 },
      { ...trip, nights: -1 },
    ],
    { nightly: 3000, threshold: 25000 },
  );
  assert.deepEqual(
    [
      report.valid,
      report.review,
      report.matches,
      report.compared,
      report.excess,
    ],
    [2, 1, 1, 1, 200],
  );
  assert.equal(retrieve(["Travel", "Hotel limit 3000"], "hotel")[0].page, 2);
});
test("compiled graph emits four updates without external services", async () => {
  for (const key of ["GROQ_API_KEY", "TAVILY_API_KEY", "AVIATIONSTACK_API_KEY"])
    delete process.env[key];
  const updates = [];
  const result = await runTravelPipeline("Pune", (name) => updates.push(name));
  assert.equal(result.llmCalls, 0);
  assert.equal(updates.length, 4);
  assert.equal(result.messages.length, 4);
});
test("tenant boundaries, independent approval, simulation and rollback to shadow", async (t) => {
  process.env.JWT_SECRET = "test-only-secret";
  const mongo = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());
  const app = express().use(express.json()).use(routes);
  const [admin, employee] = await Promise.all(
    ["manager", "sam"].map(async (username) => {
      const user = await User.create({
        username,
        email: username + "@example.org",
        password: "demo-password",
      });
      return "Bearer " + jwt.sign({ id: user.id }, process.env.JWT_SECRET);
    }),
  );
  const post = (path, body, token = admin) =>
    request(app).post(path).set("Authorization", token).send(body);
  await request(app).get("/").expect(401);
  const office = (await post("/", { name: "Example" }).expect(200)).body;
  const path = "/" + office._id;
  await request(app).get(path).set("Authorization", employee).expect(404);
  await post(path + "/member", { username: "sam", access: "employee" }).expect(
    200,
  );
  const config = { ...office.rules, mode: "automated" };
  await post(path + "/config", config, employee).expect(403);
  await post(path + "/config", config).expect(200);
  const auto = (await post(path + "/trips", trip, employee).expect(200)).body;
  assert.equal(auto.trips[0].status, "approved");
  assert.deepEqual(auto.members, []);
  const revised = (
    await post(path + "/disruption", { destination: "Pune" }).expect(200)
  ).body.trips[0];
  assert.equal(revised.total, 28000);
  assert.equal(revised.history[0].total, 25000);
  const decision = {
    id: revised.id,
    status: "approved",
    reason: "Client meeting",
  };
  await post(path + "/decision", decision, employee).expect(403);
  await post(path + "/decision", decision).expect(200);
  await post(path + "/decision", decision).expect(409);
  const own = (
    await post(path + "/trips", { ...trip, fare: 22000 }).expect(200)
  ).body.trips[0];
  await post(path + "/decision", { ...decision, id: own.id }).expect(403);
  await post(path + "/config", {
    ...config,
    version: 2,
    mode: "shadow",
  }).expect(200);
  await post(path + "/trips", trip).expect(400);
  await post(path + "/replay", { rows: [trip] }).expect(200);
});
