import mongoose, { Schema, type InferSchemaType } from "mongoose";

const pointSchema = new Schema(
  {
    type: { type: String, enum: ["Point"], required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coordinates: number[]) => coordinates.length === 2,
        message: "A Point must have exactly two coordinates",
      },
    },
  },
  { _id: false },
);

const stationSchema = new Schema(
  {
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    state: { type: String, default: null },
    zone: { type: String, default: null },
    location: { type: pointSchema, default: null },
  },
  { timestamps: true },
);

stationSchema.index({ code: 1 }, { unique: true, name: "station_code_unique" });
stationSchema.index({ location: "2dsphere" }, { name: "station_location_2dsphere" });

export type StationData = InferSchemaType<typeof stationSchema>;
export const Station = mongoose.model("Station", stationSchema);