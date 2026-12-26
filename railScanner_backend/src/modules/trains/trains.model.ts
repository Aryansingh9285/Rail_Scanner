import mongoose, { Schema, type InferSchemaType } from "mongoose";

const trainSchema = new Schema(
  {
    number: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, default: null },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

trainSchema.index({ number: 1 }, { unique: true, name: "train_number_unique" });

export type TrainData = InferSchemaType<typeof trainSchema>;
export const Train = mongoose.model("Train", trainSchema);