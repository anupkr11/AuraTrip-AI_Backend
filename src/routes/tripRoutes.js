import {rates} from "../currency.js";
import { protect } from "../middleware/authMiddleware.js";
import express from "express";
import {
  planTrip,
  planTripStream,
  getTripHistory,
} from "../controllers/tripController.js";

const router = express.Router();

function requireAccount(req, res, next) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "fallback_secret")
    return res.status(503).json({ error: "Authentication unavailable" });
  if (!req.user) return res.status(401).json({ error: "Sign in required" });
  res.set("Cache-Control", "private, no-store");
  next();
}

router.post("/plan-trip", protect, requireAccount, planTrip);
router.post("/plan-trip/stream", protect, requireAccount, planTripStream);
router.get("/rates",rates);
router.get("/history", protect, requireAccount, getTripHistory);

export default router;
