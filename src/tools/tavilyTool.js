import { tavily } from "@tavily/core";

export async function tavilySearch(query) {
  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey || apiKey.includes("your_tavily_api_key")) {
    console.warn("⚠️ Tavily API key not set. Skipping lookup.");
    return "Hotel lookup disabled. No verified hotels.";
  }

  try {
    const tvly = tavily({ apiKey });
    let timer;
    const response = await Promise.race([
      tvly.search(query, { maxResults: 4 }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("Hotel lookup timed out")), 8000);
      }),
    ]).finally(() => clearTimeout(timer));

    if (response && response.results) {
      const results = response.results.map((r, i) => {
        const title = r.title || "Unknown Title";
        const url = r.url || "";
        let snippet = (r.content || "").trim();
        if (snippet.length > 300) {
          snippet = snippet.slice(0, 300) + "...";
        }
        return `${i + 1}. **${title}**\n   ${url}\n   ${snippet}`;
      });
      return results.join("\n\n");
    }

    return "No search results returned by Tavily.";
  } catch (error) {
    console.error("Tavily API Error:", error.message);
    return "Hotel lookup unavailable. No verified hotels.";
  }
}
