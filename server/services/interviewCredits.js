import mongoose from "mongoose";
import User from "../models/user.model.js";
import Interview from "../models/interview.model.js";
export function createInterviewWithCredits(userId,details,{users=User,interviews=Interview,transact=fn=>mongoose.connection.transaction(fn)}={}){
  return transact(async session=>{
    const debited=await users.findOneAndUpdate({_id:userId,credits:{$gte:50}},{$inc:{credits:-50}},{new:true,session});
    if(!debited)return null;
    const [interview]=await interviews.create([{...details,userId:debited._id}],{session});
    return {interview,debited};
  });
}
