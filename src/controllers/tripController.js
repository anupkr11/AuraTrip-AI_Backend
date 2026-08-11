import { runTravelPipeline } from "../graph/travelGraph.js";
import { TripPlan } from "../models/TripPlan.js";

export const planTrip = async (req, res) => {
  const { userQuery, userId } = req.body;

  if (!userQuery || !userQuery.trim()) {
    return res.status(400).json({ error: "userQuery is required." });
  }

  try {
    const finalState = await runTravelPipeline(userQuery);

    // Save to database if connected
    let savedRecord = null;
    try {
      savedRecord = await TripPlan.create({
        userId: userId || "Anup_user",
        userQuery,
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
  const { userQuery, userId } = req.body;

  if (!userQuery || !userQuery.trim()) {
    return res.status(400).json({ error: "userQuery is required." });
  }

  // Set SSE Headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    sendEvent("start", { message: "Starting agent execution pipeline..." });

    const finalState = await runTravelPipeline(userQuery, (agentName, currentState) => {
      sendEvent("update", { agentName, state: currentState });
    });

    // Save to MongoDB
    let savedRecord = null;
    try {
      savedRecord = await TripPlan.create({
        userId: userId || "Anup_user",
        userQuery,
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
    const userId = req.query.userId || "anonymous_user";
    const history = await TripPlan.find({ userId }).sort({ createdAt: -1 }).limit(20);
    return res.json({ success: true, history });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
