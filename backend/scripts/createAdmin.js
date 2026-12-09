import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";

const run = async () => {
  const [, , emailArg, passwordArg, fullNameArg] = process.argv;
  const email = (emailArg || process.env.ADMIN_EMAIL || "").toLowerCase().trim();
  const password = passwordArg || process.env.ADMIN_PASSWORD || "";
  const fullName = fullNameArg || "Floor First Admin";

  if (!email) {
    console.error("Usage: node backend/scripts/createAdmin.js <email> [password] [fullName]");
    process.exit(1);
  }

  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/floor_first";
  await mongoose.connect(mongoUri);

  try {
    const existing = await User.findOne({ email });
    if (existing) {
      existing.role = "admin";
      if (passwordArg) existing.password = passwordArg;
      if (fullNameArg) existing.fullName = fullNameArg;
      await existing.save();
      console.log(`[Admin Provision] Updated existing user ${email} to role=admin`);
    } else {
      if (!password || password.length < 6) {
        console.error("Password of at least 6 characters is required to create a new admin user.");
        process.exit(1);
      }
      await User.create({
        email,
        password,
        fullName,
        username: email.split("@")[0],
        role: "admin",
      });
      console.log(`[Admin Provision] Created admin account for ${email}`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error("[Admin Provision] Failed:", err);
  process.exit(1);
});
