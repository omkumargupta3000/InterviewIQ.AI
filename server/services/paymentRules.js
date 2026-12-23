import {createHmac,timingSafeEqual} from "node:crypto";
export const PLANS=Object.freeze({basic:Object.freeze({amount:100,credits:150}),pro:Object.freeze({amount:500,credits:650})});
export function getPlan(id){return typeof id==="string"&&Object.hasOwn(PLANS,id)?PLANS[id]:null;}
export function validSignature(order,payment,signature,secret){
  if(!secret||typeof order!=="string"||typeof payment!=="string"||typeof signature!=="string"||!/^order_[A-Za-z0-9]+$/.test(order)||!/^pay_[A-Za-z0-9]+$/.test(payment)||!(/^[0-9a-f]{64}$/i.test(signature)))return false;
  const expected=createHmac("sha256",secret).update(order+"|"+payment).digest();
  return timingSafeEqual(expected,Buffer.from(signature,"hex"));
}
export function isCaptured(payment,record){
  const plan=getPlan(record.planId);
  return !!plan&&record.pricingVersion===1&&record.amount===plan.amount&&record.credits===plan.credits&&payment?.order_id===record.razorpayOrderId&&payment?.status==="captured"&&payment?.captured===true&&payment?.currency==="INR"&&payment?.amount===record.amount*100;
}
