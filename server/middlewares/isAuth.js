import {verifySession} from "../config/token.js";
import mongoose from "mongoose";
export default function isAuth(req,res,next){
  try{
    const token=req.cookies?.token;
    if(!token)return res.status(401).json({message:"Sign in required"});
    const claims=verifySession(token);
    if(typeof claims.userId!=="string"||!mongoose.isValidObjectId(claims.userId))return res.status(401).json({message:"Invalid session"});
    req.userId=claims.userId;next();
  }catch{return res.status(401).json({message:"Invalid or expired session"});}
}
