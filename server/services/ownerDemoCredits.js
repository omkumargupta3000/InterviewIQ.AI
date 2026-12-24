import User from "../models/user.model.js";

// An operator-only, one-time demo grant for an individually verified account.
// This is not called by sign-in, registration, or any public HTTP endpoint.
export function grantOwnerDemoCredits({userId, email, firebaseUid}, users=User){
  if(!userId || !email || !firebaseUid) throw new Error("Verified account identity required.");
  return users.findOneAndUpdate(
    {_id:userId,email,firebaseUid,credits:0,ownerDemoGrantedAt:{$exists:false}},
    {$inc:{credits:100},$set:{ownerDemoGrantedAt:new Date()}},
    {new:true,runValidators:true}
  );
}
