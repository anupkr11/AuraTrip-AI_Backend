import { searchFlights } from "../tools/flightTool.js";

export async function flightAgent(state) {
  const query = state.userQuery;
  const flightData = await searchFlights(query);
  return {
    flightResults: flightData,
    messages: [{ role: "assistant", content: "Flight lookup finished." }],
  };
}
