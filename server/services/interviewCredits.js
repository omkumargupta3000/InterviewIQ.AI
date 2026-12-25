import mongoose from "mongoose";
import {createHash} from "node:crypto";
import User from "../models/user.model.js";
import Interview from "../models/interview.model.js";
// Stable owner-scoped ID for a single setup attempt. No new index or client-controlled DB ID.
export function interviewAttemptId(userId,requestId){
  return createHash("sha256").update(JSON.stringify([String(userId),requestId])).digest("hex").slice(0,24);
}
export function createInterviewWithCredits(userId,details,{users=User,interviews=Interview,transact=fn=>mongoose.connection.transaction(fn)}={}){
  return transact(async session=>{
    if(details._id){
      const existing=await interviews.findOne({_id:details._id,userId}).session(session);
      if(existing){
        const debited=await users.findById(userId).session(session);
        return debited?{interview:existing,debited}:null;
      }
    }
    const debited=await users.findOneAndUpdate({_id:userId,credits:{$gte:50}},{$inc:{credits:-50}},{new:true,session});
    if(!debited)return null;
    const [interview]=await interviews.create([{...details,userId:debited._id}],{session});
    return {interview,debited};
  });
}
