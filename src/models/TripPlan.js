import mongoose from "mongoose";

const tripPlanSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    userId: { type: String, required: true },
    userQuery: { type: String, required: true },
    currency: String,
    flightResults: { type: String, default: "" },
    hotelResults: { type: String, default: "" },
    itinerary: { type: String, default: "" },
    finalResponse: { type: String, default: "" },
    llmCalls: { type: Number, default: 0 },
  },
  { timestamps: true }
);

tripPlanSchema.index({ownerId: 1, createdAt: -1});

export const TripPlan = mongoose.model("TripPlan", tripPlanSchema, "chats");
