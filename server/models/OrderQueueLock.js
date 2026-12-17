const mongoose = require("mongoose");

const orderQueueLockSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    token: { type: String, default: "" },
    expiresAt: { type: Date, default: new Date(0) },
  },
  { versionKey: false }
);

module.exports = mongoose.model("OrderQueueLock", orderQueueLockSchema);
