const mongoose = require("mongoose");

const uri = process.env.MONGO_URI;

if (!uri) {
  throw new Error("MONGO_URI must be set in the environment before running this test.");
}

mongoose
  .connect(uri)
  .then(() => {
    console.log("✅ MongoDB Connected");
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ MongoDB Error:");
    console.error(err);
    process.exit(1);
  });