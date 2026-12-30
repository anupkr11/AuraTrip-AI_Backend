import axios from "axios";

export async function searchFlights(query) {
  const apiKey = process.env.AVIATIONSTACK_API_KEY;

  if (!apiKey || apiKey.includes("your_aviationstack_api_key")) {
    console.warn("⚠️ AviationStack API key not set. Skipping lookup.");
    return "Flight lookup disabled. No verified flights.";
  }

  const route = query.match(/\b([A-Z]{3})\s*(?:->|→|to|-)\s*([A-Z]{3})\b/);
  if (!route) return "No verified flights. Specify airport codes like DEL to BOM.";
  try {
    const response = await axios.get("https://api.aviationstack.com/v1/flights", {
      params: {
        dep_iata: route[1], arr_iata: route[2],
        access_key: apiKey,
        limit: 5,
      },
    });

    const data = response.data;
    if (data && data.data && data.data.length > 0) {
      const flights = data.data.slice(0, 5).map((flight) => {
        const airline = flight.airline?.name || "Unknown Airline";
        const departure = flight.departure?.airport || "Unknown Departure";
        const arrival = flight.arrival?.airport || "Unknown Arrival";
        const status = flight.flight_status || "Scheduled";
        return `Airline: ${airline}\nDeparture: ${departure}\nArrival: ${arrival}\nStatus: ${status}\n`;
      });
      return flights.join("\n---\n");
    }

    return "No flight records retrieved from AviationStack for this query.";
  } catch (error) {
    console.error("AviationStack API Error:", error.message);
    return `Flight Search Note: Unable to query AviationStack API live (${error.message}). Suggested standard carriers evaluated for query: '${query}'.`;
  }
}
