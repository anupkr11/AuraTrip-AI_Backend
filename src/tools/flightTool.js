import axios from "axios";

export async function searchFlights(query) {
  const apiKey = process.env.AVIATIONSTACK_API_KEY;

  if (!apiKey || apiKey.includes("your_aviationstack_api_key")) {
    console.warn("⚠️ AviationStack API key not set. Returning sample mock flight results.");
    return `Airline: All Nippon Airways (ANA) | Flight: NH837 | Departure: HND (Tokyo) -> Arrival: SIN (Singapore) | Status: Scheduled | Price Est: $450
Airline: Japan Airlines (JAL) | Flight: JL712 | Departure: NRT (Tokyo) -> Arrival: BKK (Bangkok) | Status: Active | Price Est: $520
Airline: Singapore Airlines | Flight: SQ637 | Departure: KIX (Osaka) -> Arrival: SIN (Singapore) | Status: Scheduled | Price Est: $480`;
  }

  try {
    const response = await axios.get("http://api.aviationstack.com/v1/flights", {
      params: {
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
