import genToken,{cookieOptions} from "../config/token.js";
import User from "../models/user.model.js";
import {verifyGoogleIdentity} from "../services/firebase.service.js";
export function authHandlers({users=User,verifyIdentity=verifyGoogleIdentity,sign=genToken}={}) {
  return {
    async googleAuth(req,res){
      let identity;
      try{identity=await verifyIdentity(req.body?.idToken)}catch{return res.status(401).json({message:"Google sign-in could not be verified."})}
      try{
        const {uid,email,name}=identity;
        // Legacy accounts may be linked only to the owner of the verified email.
        const filter={email,$or:[{firebaseUid:uid},{firebaseUid:{$exists:false}}]};
        const user=await users.findOneAndUpdate(filter,{$set:{firebaseUid:uid,name},$setOnInsert:{email,credits:100}},{upsert:true,new:true,runValidators:true});
        if(!user)return res.status(409).json({message:"Account could not be linked."});
        res.cookie("token",sign(user._id),{...cookieOptions(),maxAge:7*24*60*60*1000});
        return res.json({_id:user._id,name:user.name,email:user.email,credits:user.credits});
      }catch(error){return res.status(error.code===11000?409:500).json({message:"Account could not be linked. Please try again."})}
    },
    logOut(_req,res){res.clearCookie("token",cookieOptions());return res.json({message:"Logged out"});}
  };
}
export const {googleAuth,logOut}=authHandlers();
