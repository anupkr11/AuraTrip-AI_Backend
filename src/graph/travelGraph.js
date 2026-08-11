import { StateGraph, START, END } from "@langchain/langgraph";
import { flightAgent } from "../agents/flightAgent.js";
import { hotelAgent } from "../agents/hotelAgent.js";
import { itineraryAgent } from "../agents/itineraryAgent.js";
import { finalAgent } from "../agents/finalAgent.js";

// Execute agents sequentially with event notifications for real-time SSE streaming
export async function runTravelPipeline(userQuery, onUpdateCallback) {
  let state = {
    userQuery,
    flightResults: "",
    hotelResults: "",
    itinerary: "",
    finalResponse: "",
    llmCalls: 0,
    messages: []
  };

  // Step 1: Flight Agent
  state = await flightAgent(state);
  if (onUpdateCallback) onUpdateCallback("flight_agent", state);

  // Step 2: Hotel Agent
  state = await hotelAgent(state);
  if (onUpdateCallback) onUpdateCallback("hotel_agent", state);

  // Step 3: Itinerary Agent
  state = await itineraryAgent(state);
  if (onUpdateCallback) onUpdateCallback("itinerary_agent", state);

  // Step 4: Final Agent
  state = await finalAgent(state);
  if (onUpdateCallback) onUpdateCallback("final_agent", state);

  return state;
}

// LangGraph JS Graph Definition
export function buildLangGraph() {
  const workflow = new StateGraph({
    channels: {
      userQuery: { value: (x, y) => y ?? x, default: () => "" },
      flightResults: { value: (x, y) => y ?? x, default: () => "" },
      hotelResults: { value: (x, y) => y ?? x, default: () => "" },
      itinerary: { value: (x, y) => y ?? x, default: () => "" },
      finalResponse: { value: (x, y) => y ?? x, default: () => "" },
      llmCalls: { value: (x, y) => y ?? x, default: () => 0 },
      messages: { value: (x, y) => x.concat(y), default: () => [] }
    }
  });

  workflow.addNode("flight_agent", flightAgent);
  workflow.addNode("hotel_agent", hotelAgent);
  workflow.addNode("itinerary_agent", itineraryAgent);
  workflow.addNode("final_agent", finalAgent);

  workflow.addEdge(START, "flight_agent");
  workflow.addEdge("flight_agent", "hotel_agent");
  workflow.addEdge("hotel_agent", "itinerary_agent");
  workflow.addEdge("itinerary_agent", "final_agent");
  workflow.addEdge("final_agent", END);

  return workflow.compile();
}
