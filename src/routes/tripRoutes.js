import express from "express";
import { planTrip, planTripStream, getTripHistory } from "../controllers/tripController.js";

const router = express.Router();

router.post("/plan-trip", planTrip);
router.post("/plan-trip/stream", planTripStream);
router.get("/history", getTripHistory);

export default router;
