import mongoose from "mongoose";

const tripPlanSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, default: "Anup_user" },
    userQuery: { type: String, required: true },
    flightResults: { type: String, default: "" },
    hotelResults: { type: String, default: "" },
    itinerary: { type: String, default: "" },
    finalResponse: { type: String, default: "" },
    llmCalls: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const TripPlan = mongoose.model("TripPlan", tripPlanSchema, "chats");
