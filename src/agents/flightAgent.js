import { searchFlights } from "../tools/flightTool.js";

export async function flightAgent(state) {
  const query = state.userQuery;
  const flightData = await searchFlights(query);
  return {
    ...state,
    flightResults: flightData,
    messages: [
      ...(state.messages || []),
      { role: "assistant", content: "Flight results fetched successfully." }
    ]
  };
}
