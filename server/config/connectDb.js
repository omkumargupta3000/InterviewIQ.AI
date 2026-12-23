import mongoose from "mongoose";
import User from "../models/user.model.js";
import Payment from "../models/payment.model.js";
import Interview from "../models/interview.model.js";
export default async function connectDb(){
  if(!process.env.MONGODB_URL)throw new Error("MONGODB_URL is missing");
  await mongoose.connect(process.env.MONGODB_URL,{serverSelectionTimeoutMS:10000});
  // Do not start accepting orders until unique constraints are ready.
  await Promise.all([User.init(),Payment.init(),Interview.init()]);
  console.log("MongoDB connected");
}
