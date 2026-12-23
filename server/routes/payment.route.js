import express from "express"
import isAuth from "../middlewares/isAuth.js"
import { createOrder, verifyPayment } from "../controllers/payment.controller.js"



import {limitRequests} from "../middlewares/security.js";
const paymentLimit=limitRequests(20,10*60*1000,req=>req.userId);
const paymentRouter = express.Router()

paymentRouter.post("/order" , isAuth , paymentLimit, createOrder )
paymentRouter.post("/verify" , isAuth , paymentLimit, verifyPayment )


export default paymentRouter