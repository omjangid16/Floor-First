import "dotenv/config";
import mongoose from "mongoose";
import { seedAllData } from "./utils/seedService.js";

const seedDatabase = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/floor_first";
    await mongoose.connect(mongoUri);
    console.log(`[Seed] Connected to MongoDB at ${mongoUri}`);

    const { userResult, categoryResult, productResult } = await seedAllData();

    console.log("[Seed] Users:", userResult);
    console.log("[Seed] Categories:", categoryResult);
    console.log("[Seed] Products:", productResult);
    console.log("[Seed] Seeding completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("[Seed] Error seeding database:", error);
    process.exit(1);
  }
};

seedDatabase();
