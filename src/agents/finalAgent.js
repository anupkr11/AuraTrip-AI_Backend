import { render } from "./plan.js";

// Calculate the summary from the same daily costs. A second rewrite can change the itinerary.
export async function finalAgent(state) {
  const { plan } = state;
  const finalResponse = plan
    ? render(plan, state.currency, state.flightResults).summary
    : state.itinerary;
  return {
    finalResponse,
    messages: [{ role: "assistant", content: finalResponse }],
  };
}
