import Razorpay from "razorpay";
export function getRazorpay(){
  if(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET)throw new Error("Payments not configured");
  // Never enable real charges accidentally in a demo or after a new deployment.
  if(!process.env.RAZORPAY_KEY_ID.startsWith("rzp_test_")&&process.env.ENABLE_LIVE_PAYMENTS!=="true")throw new Error("Live payments disabled");
  return new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET});
}
