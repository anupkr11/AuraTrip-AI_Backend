import {currencies} from "../currency.js";
import { runTravelPipeline } from "../graph/travelGraph.js";
import { TripPlan } from "../models/TripPlan.js";

export const planTrip = async (req, res) => {
  const { userQuery, currency = "INR" } = req.body;
  if(!currencies.includes(currency)) return res.status(400).json({error:"Unsupported currency"});

  if (typeof userQuery !== "string" || !userQuery.trim()) {
    return res.status(400).json({ error: "userQuery is required." });
  }

  try {
    const finalState = await runTravelPipeline(userQuery, undefined, currency);

    // Save to database if connected
    let savedRecord = null;
    try {
      savedRecord = await TripPlan.create({
        ownerId: req.user._id,
        userId: req.user.username,
        userQuery,
        currency,
        flightResults: finalState.flightResults,
        hotelResults: finalState.hotelResults,
        itinerary: finalState.itinerary,
        finalResponse: finalState.finalResponse,
        llmCalls: finalState.llmCalls,
      });
    } catch (dbErr) {
      console.warn("DB save skipped:", dbErr.message);
    }

    return res.json({
      success: true,
      data: finalState,
      savedId: savedRecord?._id || null,
    });
  } catch (error) {
    console.error("Trip planning error:", error);
    return res.status(500).json({ error: error.message || "Failed to generate travel plan." });
  }
};

export const planTripStream = async (req, res) => {
  const { userQuery, currency = "INR" } = req.body;
  if(!currencies.includes(currency)) return res.status(400).json({error:"Unsupported currency"});

  if (typeof userQuery !== "string" || !userQuery.trim()) {
    return res.status(400).json({ error: "userQuery is required." });
  }

  // Set SSE Headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Connection", "keep-alive");

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    sendEvent("start", { message: "Starting agent execution pipeline..." });

    const finalState = await runTravelPipeline(userQuery, (agentName, currentState) => {
      sendEvent("update", { agentName, state: currentState });
    }, currency);

    // Save to MongoDB
    let savedRecord = null;
    try {
      savedRecord = await TripPlan.create({
        ownerId: req.user._id,
        userId: req.user.username,
        userQuery,
        currency,
        flightResults: finalState.flightResults,
        hotelResults: finalState.hotelResults,
        itinerary: finalState.itinerary,
        finalResponse: finalState.finalResponse,
        llmCalls: finalState.llmCalls,
      });
    } catch (dbErr) {
      console.warn("DB save skipped:", dbErr.message);
    }

    sendEvent("complete", { finalState, savedId: savedRecord?._id || null });
    res.end();
  } catch (error) {
    sendEvent("error", { error: error.message });
    res.end();
  }
};

export const getTripHistory = async (req, res) => {
  try {
    const history = await TripPlan.find({ ownerId: req.user._id }).sort({ createdAt: -1 }).limit(20);
    return res.json({ success: true, history });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
