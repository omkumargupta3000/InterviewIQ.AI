import {createInterviewWithCredits,interviewAttemptId} from "../services/interviewCredits.js";
import {validText,validList,parseQuestions,safeResumeText,ownedInterviewQuery} from "../services/interviewRules.js";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import {buildRubrics,evaluateRubricAnswer,zeroRubricGrade} from "../services/rubricEvaluation.js";
import { askAi } from "../services/openRouter.service.js";
import User from "../models/user.model.js";
import Interview from "../models/interview.model.js";

export const analyzeResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Resume required" });
    }
    if(!req.file.buffer?.subarray(0,5).equals(Buffer.from("%PDF-")))return res.status(400).json({message:"Upload a valid PDF"});
    const documentTask=pdfjsLib.getDocument({data:new Uint8Array(req.file.buffer),isEvalSupported:false,disableFontFace:true,useSystemFonts:false});
    let resumeText="";
    try {
      const pdf=await documentTask.promise;
      if(pdf.numPages>12)return res.status(400).json({message:"Resume must contain at most 12 pages"});
      for(let pageNum=1;pageNum<=pdf.numPages&&resumeText.length<24000;pageNum++){
        const page=await pdf.getPage(pageNum);
        const content=await page.getTextContent();
        resumeText+=content.items.map(item=>item.str||"").join(" ")+" ";
        page.cleanup();
      }
    } finally {await documentTask.destroy();}
    resumeText=safeResumeText(resumeText);
    if(!resumeText)return res.status(400).json({message:"No readable resume text found"});
    const messages = [
      {
        role: "system",
        content: `
Extract structured data from resume.

Return strictly JSON:

{
  "role": "string",
  "experience": "string",
  "projects": ["project1", "project2"],
  "skills": ["skill1", "skill2"]
}
`
      },
      {
        role: "user",
        content: resumeText
      }
    ];


    const aiResponse = await askAi(messages)

    const parsed = JSON.parse(aiResponse);

    if(!validText(parsed.role,120)||!validText(parsed.experience,200)||!validList(parsed.projects)||!validList(parsed.skills))throw new Error("Invalid resume analysis");


    res.json({
      role: parsed.role,
      experience: parsed.experience,
      projects: parsed.projects,
      skills: parsed.skills,
      resumeText
    });

  } catch (error) {
    return res.status(502).json({message:"Resume could not be analysed. Please check the PDF and try again."});
  }
};


function setupResponse(res,interview,user){
  if(interview.status==="completed"||interview.questions.some(q=>q.feedback))return res.status(409).json({message:"This interview was already started. Start a new interview or view history."});
  return res.json({
    interviewId: interview._id,
    creditsLeft:user.credits,
    userName:user.name,
    questions:interview.questions.map(q=>({question:q.question,difficulty:q.difficulty,timeLimit:q.timeLimit,_id:q._id}))
  });
}
export const generateQuestion = async (req, res) => {
  try {
    let { role, experience, mode, resumeText, projects, skills, requestId } = req.body

    if(!validText(role,120)||!validText(experience,200)||!["HR","Technical"].includes(mode)||!validText(resumeText??"",24000,true)||!validList(projects??[])||!validList(skills??[]))return res.status(400).json({message:"Invalid interview setup."});
    if(requestId!==undefined&&(typeof requestId!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId)))return res.status(400).json({message:"Invalid interview attempt ID."});
    role=role.trim(); experience=experience.trim();
    const user = await User.findById(req.userId)

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    const attemptId=requestId?interviewAttemptId(req.userId,requestId):undefined;
    if(attemptId){
      const existing=await Interview.findOne(ownedInterviewQuery(attemptId,req.userId));
      if(existing)return setupResponse(res,existing,user);
    }
    if (user.credits < 50) {
      return res.status(400).json({
        message: "Not enough credits. Minimum 50 required."
      });
    }

    const projectText = Array.isArray(projects) && projects.length
      ? projects.join(", ")
      : "None";

    const skillsText = Array.isArray(skills) && skills.length
      ? skills.join(", ")
      : "None";

    const safeResume = safeResumeText(resumeText||"") || "None";

    const userPrompt = `
    Role:${role}
    Experience:${experience}
    InterviewMode:${mode}
    Projects:${projectText}
    Skills:${skillsText},
    Resume:${safeResume}
    `;

    if (!userPrompt.trim()) {
      return res.status(400).json({
        message: "Prompt content is empty."
      });
    }

    const messages = [

      {
        role: "system",
        content: `
You are a real human interviewer conducting a professional interview.

Speak in simple, natural English as if you are directly talking to the candidate.

Generate exactly 5 interview questions.

Strict Rules:
- Each question must contain between 15 and 25 words.
- Each question must be a single complete sentence.
- Do NOT number them.
- Do NOT add explanations.
- Do NOT add extra text before or after.
- One question per line only.
- Keep language simple and conversational.
- Questions must feel practical and realistic.

Difficulty progression:
Question 1 → easy
Question 2 → easy
Question 3 → medium
Question 4 → medium
Question 5 → hard

Make questions based on the candidate’s role, experience,interviewMode, projects, skills, and resume details.
`
      }
      ,
      {
        role: "user",
        content: userPrompt
      }
    ];


    const aiResponse = await askAi(messages)

    if (!aiResponse || !aiResponse.trim()) {

      return res.status(500).json({
        message: "AI returned empty response."
      });

    }

    const questionDrafts=parseQuestions(aiResponse);
    const rubrics=await buildRubrics(questionDrafts);
    const questions=questionDrafts.map((q,i)=>({...q,rubric:rubrics[i]}));
    // Generate before charging; debit and session creation then commit atomically.
    const created=await createInterviewWithCredits(req.userId,{...(attemptId?{_id:attemptId}:{}),role,experience,mode,questions});
    if(!created)return res.status(409).json({message:"Not enough credits."});
    const {interview,debited}=created;
    return setupResponse(res,interview,debited);
  } catch (error) {
    return res.status(502).json({message:"Interview could not be created. No credits were deducted if the transaction failed."})
  }
}


const submittedResponse=()=>({recorded:true,feedback:"Response recorded. Results are available after the interview."});
function publicQuestionResult(q){
  return {question:q.question,score:q.score||0,feedback:q.feedback||"",
    confidence:q.confidence||0,communication:q.communication||0,correctness:q.correctness||0,
    ...(q.grading?.version?{gradingVersion:q.grading.version}:{}),
    ...(q.grading?.referenceAnswer?{referenceAnswer:q.grading.referenceAnswer}:{})};
}

export const submitAnswer = async (req, res) => {
  try {
    const { interviewId, questionIndex, answer, timeTaken } = req.body

    if(!(typeof interviewId==="string"&&/^[a-f0-9]{24}$/i.test(interviewId))||!Number.isInteger(questionIndex)||questionIndex<0||questionIndex>=5||!validText(answer,12000,true)||typeof timeTaken!=="number"||!Number.isFinite(timeTaken)||timeTaken<0||timeTaken>600)return res.status(400).json({message:"Invalid answer submission"});
    const query=ownedInterviewQuery(interviewId,req.userId);
    const interview=await Interview.findOne(query);
    if(!interview||!interview.questions[questionIndex])return res.status(404).json({message:"Interview not found"});
    const question=interview.questions[questionIndex];
    if(question.feedback)return res.json(submittedResponse());
    if(interview.status!=="Incompleted")return res.status(409).json({message:"Interview is already completed"});
    if(interview.questions.slice(0,questionIndex).some(q=>!q.feedback))return res.status(409).json({message:"Answer earlier questions first"});
    const field="questions."+questionIndex;
    const save=async result=>{
      const set=Object.fromEntries(Object.entries(result).map(([k,v])=>[field+"."+k,v]));
      const updated=await Interview.findOneAndUpdate({...query,status:"Incompleted",[field+".feedback"]:{$in:[null,""]}},{$set:set},{new:true,runValidators:true});
      if(updated)return res.json(submittedResponse());
      const current=await Interview.findOne(query);
      if(current?.questions[questionIndex]?.feedback)return res.json(submittedResponse());
      return res.status(409).json({message:"Interview state changed. Retry."});
    };
    // New sessions already have frozen criteria. Legacy unanswered questions get a scheme based only on the question.
    const rubric=question.rubric||(await buildRubrics([question.question]))[0];
    if(timeTaken>question.timeLimit)return save({answer,rubric,...zeroRubricGrade(rubric,"Time limit exceeded. Answer not evaluated.")});
    return save({answer,rubric,...await evaluateRubricAnswer(question.question,rubric,answer)});
  } catch (error) {
    return res.status(502).json({message:"Answer could not be evaluated. Retry."})

  }
}


export const finishInterview = async (req,res) => {
  try {
    const {interviewId} = req.body
    if(!(typeof interviewId==="string"&&/^[a-f0-9]{24}$/i.test(interviewId)))return res.status(400).json({message:"Invalid interview ID"});
    const query=ownedInterviewQuery(interviewId,req.userId);
    const interview=await Interview.findOne(query);
    if(!interview)return res.status(404).json({message:"Interview not found"});
    if(interview.status!=="completed"&&interview.questions.some(q=>!q.feedback))return res.status(409).json({message:"Complete every question before finishing."});

    const totalQuestions = interview.questions.length;

    let totalScore = 0;
    let totalConfidence = 0;
    let totalCommunication = 0;
    let totalCorrectness = 0;

    interview.questions.forEach((q) => {
      totalScore += q.score || 0;
      totalConfidence += q.confidence || 0;
      totalCommunication += q.communication || 0;
      totalCorrectness += q.correctness || 0;
    });

    const finalScore = totalQuestions
      ? totalScore / totalQuestions
      : 0;

    const avgConfidence = totalQuestions
      ? totalConfidence / totalQuestions
      : 0;

    const avgCommunication = totalQuestions
      ? totalCommunication / totalQuestions
      : 0;

    const avgCorrectness = totalQuestions
      ? totalCorrectness / totalQuestions
      : 0;

    if(interview.status!=="completed")await Interview.updateOne({...query,status:"Incompleted"},{$set:{finalScore:Number(finalScore.toFixed(1)),status:"completed"}});

    return res.status(200).json({
       finalScore: Number(finalScore.toFixed(1)),
      confidence: Number(avgConfidence.toFixed(1)),
      communication: Number(avgCommunication.toFixed(1)),
      correctness: Number(avgCorrectness.toFixed(1)),
      questionWiseScore: interview.questions.map(publicQuestionResult),
    })
  } catch (error) {
    return res.status(500).json({message:"Interview could not be finished."})
  }
}


export const getMyInterviews = async (req,res) => {
  try {
    const interviews = await Interview.find({userId:req.userId})
    .sort({ createdAt: -1 })
    .select("role experience mode finalScore status createdAt");

    return res.status(200).json(interviews.map(interview=>({...interview.toObject(),finalScore:Number((interview.finalScore||0).toFixed(1))})))

  } catch (error) {
     return res.status(500).json({message:"History unavailable."})
  }
}

export const getInterviewReport = async (req,res) => {
  try {
    if(!(typeof req.params.id==="string"&&/^[a-f0-9]{24}$/i.test(req.params.id)))return res.status(400).json({message:"Invalid interview ID"});
    const interview = await Interview.findOne(ownedInterviewQuery(req.params.id,req.userId))

    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }


    if(interview.status!=="completed")return res.status(409).json({message:"Finish the interview to view your report."});

    const totalQuestions = interview.questions.length;

    let totalConfidence = 0;
    let totalCommunication = 0;
    let totalCorrectness = 0;

    interview.questions.forEach((q) => {
      totalConfidence += q.confidence || 0;
      totalCommunication += q.communication || 0;
      totalCorrectness += q.correctness || 0;
    });
    const avgConfidence = totalQuestions
      ? totalConfidence / totalQuestions
      : 0;

    const avgCommunication = totalQuestions
      ? totalCommunication / totalQuestions
      : 0;

    const avgCorrectness = totalQuestions
      ? totalCorrectness / totalQuestions
      : 0;

       return res.json({
      finalScore: Number((interview.finalScore||0).toFixed(1)),
      confidence: Number(avgConfidence.toFixed(1)),
      communication: Number(avgCommunication.toFixed(1)),
      correctness: Number(avgCorrectness.toFixed(1)),
      questionWiseScore: interview.questions.map(publicQuestionResult)
    });

  } catch (error) {
    return res.status(500).json({message:"Report unavailable."})
  }
}




