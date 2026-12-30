import { StateGraph, START, END } from "@langchain/langgraph";
import { flightAgent } from "../agents/flightAgent.js";
import { hotelAgent } from "../agents/hotelAgent.js";
import { itineraryAgent } from "../agents/itineraryAgent.js";
import { finalAgent } from "../agents/finalAgent.js";

export async function runTravelPipeline(
  userQuery,
  onUpdateCallback,
  currency = "INR",
) {
  const stream = await graph.stream(
    { userQuery, currency },
    { streamMode: "updates" },
  );
  let state = {
    userQuery,
    currency,
    messages: [],
    llmCalls: 0,
    flightResults: "",
    hotelResults: "",
    itinerary: "",
    finalResponse: "",
  };
  for await (const update of stream) {
    for (const [name, result] of Object.entries(update)) {
      const { plan, ...visible } = result;
      state = {
        ...state,
        ...visible,
        messages: [...state.messages, ...(visible.messages || [])],
      };
      onUpdateCallback?.(name, state);
    }
  }
  return state;
}

// LangGraph JS Graph Definition
export function buildLangGraph() {
  const workflow = new StateGraph({
    channels: {
      plan: { value: (_, y) => y, default: () => null },
      currency: { value: (x, y) => y ?? x, default: () => "INR" },
      userQuery: { value: (x, y) => y ?? x, default: () => "" },
      flightResults: { value: (x, y) => y ?? x, default: () => "" },
      hotelResults: { value: (x, y) => y ?? x, default: () => "" },
      itinerary: { value: (x, y) => y ?? x, default: () => "" },
      finalResponse: { value: (x, y) => y ?? x, default: () => "" },
      llmCalls: { value: (x, y) => y ?? x, default: () => 0 },
      messages: { value: (x, y) => x.concat(y), default: () => [] },
    },
  });

  workflow.addNode("flight_agent", flightAgent);
  workflow.addNode("hotel_agent", hotelAgent);
  workflow.addNode("itinerary_agent", itineraryAgent);
  workflow.addNode("final_agent", finalAgent);

  workflow.addEdge(START, "flight_agent");
  workflow.addEdge(START, "hotel_agent");
  workflow.addEdge(["flight_agent", "hotel_agent"], "itinerary_agent");
  workflow.addEdge("itinerary_agent", "final_agent");
  workflow.addEdge("final_agent", END);

  return workflow.compile();
}

const graph = buildLangGraph();
