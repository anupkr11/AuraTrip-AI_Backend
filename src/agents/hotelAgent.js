import { tavilySearch } from "../tools/tavilyTool.js";

export async function hotelAgent(state) {
  const query = `Best hotels for ${state.userQuery}`;
  const hotelResults = await tavilySearch(query);
  return {
    ...state,
    hotelResults: hotelResults,
    messages: [
      ...(state.messages || []),
      { role: "assistant", content: "Hotel information fetched successfully." }
    ]
  };
}
