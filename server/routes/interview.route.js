import express from "express"
import isAuth from "../middlewares/isAuth.js"
import { upload } from "../middlewares/multer.js"
import { analyzeResume, finishInterview, generateQuestion, getInterviewReport, getMyInterviews, submitAnswer } from "../controllers/interview.controller.js"




import {limitRequests} from "../middlewares/security.js";
const aiLimit=limitRequests(45,10*60*1000,req=>req.userId);
const interviewRouter = express.Router()

interviewRouter.post("/resume",isAuth,aiLimit,upload.single("resume"),analyzeResume)
interviewRouter.post("/generate-questions",isAuth,aiLimit,generateQuestion)
interviewRouter.post("/submit-answer",isAuth,aiLimit,submitAnswer)
interviewRouter.post("/finish",isAuth,finishInterview)

interviewRouter.get("/get-interview",isAuth,getMyInterviews)
interviewRouter.get("/report/:id",isAuth,getInterviewReport)



export default interviewRouter