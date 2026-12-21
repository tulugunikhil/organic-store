require("dotenv").config();

const mongoose = require("mongoose");
const User = require("../models/User");
const { hashPassword } = require("../utils/password");

const migratePasswords = async () => {
  if (process.env.CONFIRM_PASSWORD_MIGRATION !== "YES") {
    throw new Error("Set CONFIRM_PASSWORD_MIGRATION=YES after backing up the target database.");
  }
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI must be configured.");

  await mongoose.connect(process.env.MONGO_URI);
  let migrated = 0;
  try {
    const users = User.find().select("+password").cursor();
    for await (const user of users) {
      if (user.password.startsWith("scrypt$")) continue;
      user.password = await hashPassword(user.password);
      await user.save();
      migrated += 1;
    }
    console.log(`Migrated ${migrated} password record(s).`);
  } finally {
    await mongoose.disconnect();
  }
};

migratePasswords().catch((error) => {
  console.error("Password migration failed:", error.message);
  process.exitCode = 1;
});
