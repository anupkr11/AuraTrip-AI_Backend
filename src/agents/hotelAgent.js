import { tavilySearch } from "../tools/tavilyTool.js";

export async function hotelAgent(state) {
  const query = `Best hotels for ${state.userQuery}, nightly prices in ${state.currency}`;
  const hotelResults = await tavilySearch(query);
  return {
    hotelResults: hotelResults,
    messages: [{ role: "assistant", content: "Hotel lookup finished." }],
  };
}
