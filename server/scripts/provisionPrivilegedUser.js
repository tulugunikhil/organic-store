require("dotenv").config();

const mongoose = require("mongoose");
const User = require("../models/User");
const { hashPassword } = require("../utils/password");

const ask = async (question) => {
  const readline = require("node:readline/promises");
  const interfaceInstance = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return (await interfaceInstance.question(question)).trim();
  } finally {
    interfaceInstance.close();
  }
};

const askSecret = (question) => new Promise((resolve, reject) => {
  if (!process.stdin.isTTY) {
    reject(new Error("Run this command from an interactive terminal to enter the password securely."));
    return;
  }

  let value = "";
  const onData = (chunk) => {
    const character = chunk.toString("utf8");
    if (character === "\u0003") {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      reject(new Error("Account provisioning cancelled."));
      return;
    }
    if (character === "\r" || character === "\n") {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      resolve(value);
      return;
    }
    if (character === "\u0008" || character === "\u007f") {
      value = value.slice(0, -1);
      return;
    }
    value += character;
  };

  process.stdout.write(question);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on("data", onData);
});

const provisionPrivilegedUser = async () => {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI must be configured.");

  const role = await ask("Account role (admin or seller): ");
  if (role !== "admin" && role !== "seller") throw new Error("Role must be admin or seller.");

  const name = await ask("Name: ");
  const email = (await ask("Email: ")).toLowerCase();
  const gstNumber = role === "seller" ? await ask("GST number: ") : "";
  const password = await askSecret("Password (8-128 characters; input hidden): ");
  if (!name || !email || (role === "seller" && !gstNumber)) {
    throw new Error("Name, email, and seller GST number are required.");
  }
  if (password.length < 8 || password.length > 128) {
    throw new Error("Password must be between 8 and 128 characters.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const existing = await User.findOne({ email });
    if (existing) throw new Error("An account already exists for that email.");

    await User.create({
      name,
      email,
      password: await hashPassword(password),
      role,
      gstNumber,
    });
    console.log(`${role} account provisioned.`);
  } finally {
    await mongoose.disconnect();
  }
};

provisionPrivilegedUser().catch((error) => {
  console.error("Privileged account provisioning failed:", error.message);
  process.exitCode = 1;
});
