import { tavily } from "@tavily/core";
import axios from "axios";

export async function tavilySearch(query) {
  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey || apiKey.includes("your_tavily_api_key")) {
    console.warn("⚠️ Tavily API key not set. Returning sample mock hotel search results.");
    return `1. **Park Hyatt Tokyo**\n   https://www.hyatt.com/en-US/hotel/japan/park-hyatt-tokyo\n   Luxury hotel located in Shinjuku offering iconic skyline views, gourmet dining, spa facilities, and premium accommodations.\n\n2. **Trunk Hotel Shibuya**\n   https://trunk-hotel.com/\n   Modern boutique hotel in the heart of Shibuya featuring contemporary design, eco-friendly amenities, and vibrant local atmosphere.\n\n3. **Hoshinoya Tokyo**\n   https://hoshinoya.com/tokyo/\n   Traditional Japanese ryokan style luxury hotel in Otemachi with hot spring baths and multi-course Kaiseki dining.`;
  }

  try {
    const tvly = tavily({ apiKey });
    const response = await tvly.search(query, { maxResults: 5 });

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
    return `Hotel Search Note: Tavily API query encountered an error (${error.message}). Recommended top-rated stay options evaluated for: '${query}'.`;
  }
}
