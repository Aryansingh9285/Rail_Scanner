import mongoose, { Schema, type InferSchemaType } from "mongoose";

const timetableStopSchema = new Schema(
  {
    train: { type: Schema.Types.ObjectId, ref: "Train", required: true },
    trainNumber: { type: String, required: true },
    sequence: { type: Number, required: true, min: 0 },
    station: { type: Schema.Types.ObjectId, ref: "Station", required: true },
    stationCode: { type: String, required: true },
    dayOffset: { type: Number, required: true, min: 0 },
    arrival: { type: String, default: null },
    departure: { type: String, default: null },
  },
  { timestamps: true },
);

timetableStopSchema.index(
  { trainNumber: 1, sequence: 1 },
  { unique: true, name: "train_number_sequence_unique" },
);

export type TimetableStopData = InferSchemaType<typeof timetableStopSchema>;
export const TimetableStop = mongoose.model("TimetableStop", timetableStopSchema);