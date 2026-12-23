import mongoose from "mongoose";
import Payment from "../models/payment.model.js";
import User from "../models/user.model.js";
import {getRazorpay} from "../services/razorpay.service.js";
import {getPlan,validSignature,isCaptured} from "../services/paymentRules.js";
import {randomUUID} from "node:crypto";
export function paymentHandlers({payments=Payment,users=User,gateway=getRazorpay,transact=fn=>mongoose.connection.transaction(fn)}={}){
  const publicUser=u=>({_id:u._id,name:u.name,email:u.email,credits:u.credits});
  return {
    async createOrder(req,res){
      const planId=req.body?.planId,plan=getPlan(planId);
      if(!plan)return res.status(400).json({message:"Invalid paid plan"});
      // Ignore client-supplied price/credits. Only the server's published plans matter.
      try{
        const order=await gateway().orders.create({amount:plan.amount*100,currency:"INR",receipt:randomUUID()});
        if(order.amount!==plan.amount*100||order.currency!=="INR"||typeof order.id!=="string")throw new Error("Unexpected order");
        await payments.create({userId:req.userId,planId,...plan,razorpayOrderId:order.id,pricingVersion:1,status:"created"});
        return res.json({id:order.id,amount:order.amount,currency:order.currency});
      }catch{return res.status(503).json({message:"Payment order unavailable. No credits were charged."})}
    },
    async verifyPayment(req,res){
      const {razorpay_order_id:orderId,razorpay_payment_id:paymentId,razorpay_signature:signature}=req.body||{};
      if(!validSignature(orderId,paymentId,signature,process.env.RAZORPAY_KEY_SECRET))return res.status(400).json({message:"Invalid payment signature"});
      try{
        const record=await payments.findOne({razorpayOrderId:orderId,userId:req.userId});
        if(!record)return res.status(404).json({message:"Payment not found"});
        if(record.pricingVersion!==1)return res.status(409).json({message:"Legacy order requires manual reconciliation."});
        if(record.status==="paid"){
          if(record.razorpayPaymentId!==paymentId)return res.status(409).json({message:"Payment already matched to another reference"});
          const user=await users.findById(req.userId);
          if(!user)return res.status(404).json({message:"User not found"});
          return res.json({success:true,user:publicUser(user),replayed:true});
        }
        const actual=await gateway().payments.fetch(paymentId);
        if(actual.id!==paymentId||!isCaptured(actual,record))return res.status(409).json({message:"Payment is not captured for this order and amount. Try verification again later."});
        // MongoDB transaction (Atlas replica set): mark order paid and add credits together.
        const result=await transact(async session=>{
          const claimed=await payments.findOneAndUpdate({_id:record._id,userId:req.userId,status:"created",pricingVersion:1},{$set:{status:"paid",razorpayPaymentId:paymentId}},{new:true,session});
          if(!claimed){
            const current=await payments.findOne({_id:record._id,userId:req.userId}).session(session);
            if(current?.status!=="paid"||current.razorpayPaymentId!==paymentId)throw new Error("Payment conflict");
            const user=await users.findById(req.userId).session(session);if(!user)throw new Error("User missing");
            return {user:publicUser(user),replayed:true};
          }
          const user=await users.findByIdAndUpdate(req.userId,{$inc:{credits:claimed.credits}},{new:true,session});
          if(!user)throw new Error("User missing");
          return {user:publicUser(user),replayed:false};
        });
        return res.json({success:true,...result});
      }catch{return res.status(503).json({message:"Verification could not be completed. Retry with the same payment reference; do not pay again."})}
    }
  };
}
export const {createOrder,verifyPayment}=paymentHandlers();
