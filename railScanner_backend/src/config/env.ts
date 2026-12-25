import "dotenv/config";
import { z } from "zod";


export const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .refine(
      (value) => value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
      "MONGODB_URI must be a MongoDB connection string",
    ),
 
  WEB_ORIGIN: z
    .string()
    .url("WEB_ORIGIN must be a valid URL")
    .refine(
      (value) => value.startsWith("http://") || value.startsWith("https://"),
      "WEB_ORIGIN must use http or https",
    ),
});


const result = envSchema.safeParse(process.env);

if (!result.success) {
  const problems = result.error.issues
    .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

export const env = result.data;
