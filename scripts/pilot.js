// Bind only on loopback. The pilot never connects to the deployment database.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import auth from "../src/routes/authRoutes.js";
import ops from "../src/ops/routes.js";
import trips from "../src/routes/tripRoutes.js";
process.env.JWT_SECRET = randomUUID();
process.env.OPS_AI = "false";
for (const key of ["GROQ_API_KEY", "TAVILY_API_KEY", "AVIATIONSTACK_API_KEY"])
  delete process.env[key];
const mongo = await MongoMemoryServer.create();
await mongoose.connect(mongo.getUri());
const server = express()
  .use(cors({ origin: ["http://127.0.0.1:3198", "http://localhost:3000"] }))
  .use(express.json({ limit: "512kb" }))
  .use("/api/auth", auth)
  .use("/api/ops", ops)
  .use("/api", trips)
  .listen(5319, "127.0.0.1", () =>
    console.log("Temporary pilot API on http://127.0.0.1:5319"),
  );
async function stop() {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
if (process.send)
  process.on("message", async (message) => {
    if (message === "stop") {
      await stop();
      process.disconnect();
    }
  });
