import "dotenv/config";
import express from "express";
import connectDb from "./config/connectDb.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import authRouter from "./routes/auth.route.js";
import userRouter from "./routes/user.route.js";
import interviewRouter from "./routes/interview.route.js";
import paymentRouter from "./routes/payment.route.js";
import {originGuard,limitRequests} from "./middlewares/security.js";

if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw new Error("Configure a JWT_SECRET of at least 32 characters");
if(!process.env.FIREBASE_PROJECT_ID)throw new Error("Configure FIREBASE_PROJECT_ID");
const defaultOrigins=process.env.NODE_ENV==="production"?"https://interview-iq-ai-jet.vercel.app":"http://localhost:5173,http://localhost:5174";
const origins=(process.env.CLIENT_ORIGINS||defaultOrigins).split(",").map(s=>s.trim()).filter(Boolean);
const app=express();
app.disable("x-powered-by");
if(process.env.TRUST_PROXY_HOPS){
  const hops=Number(process.env.TRUST_PROXY_HOPS);if(!Number.isInteger(hops)||hops<1||hops>5)throw new Error("Invalid proxy hops");app.set("trust proxy",hops);
}
app.use((_req,res,next)=>{res.set({"X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","Cache-Control":"no-store"});next()});
app.use(originGuard(origins));
app.use(cors({origin:origins,credentials:true}));
app.use(express.json({limit:"128kb"}));app.use(cookieParser());
app.get("/api/health",(_req,res)=>res.json({status:"ok"}));
app.use("/api/auth",limitRequests(30,10*60*1000),authRouter);
app.use("/api/user",userRouter);
app.use("/api/interview",interviewRouter);
app.use("/api/payment",paymentRouter);
app.use((error,_req,res,_next)=>{
  if(res.headersSent)return _next(error);
  const status=error.code==="LIMIT_FILE_SIZE"||error.status===413?413:400;
  res.status(status).json({message:status===413?"File or request is too large":"Invalid request"});
});
await connectDb();
const port=Number(process.env.PORT||6000);
app.listen(port,process.env.HOST||"0.0.0.0",()=>console.log("InterviewIQ server started on port",port));
