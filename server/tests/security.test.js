import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import jwt from "jsonwebtoken";
import {authHandlers} from "../controllers/auth.controller.js";
import {paymentHandlers} from "../controllers/payment.controller.js";
import {genToken,verifySession,cookieOptions} from "../config/token.js";
import {originGuard} from "../middlewares/security.js";
import {getPlan,validSignature,isCaptured} from "../services/paymentRules.js";
import {parseQuestions,parseFeedback,safeResumeText,ownedInterviewQuery} from "../services/interviewRules.js";
import {getInterviewReport,finishInterview,submitAnswer} from "../controllers/interview.controller.js";
import Interview from "../models/interview.model.js";
process.env.JWT_SECRET="synthetic-test-session-secret-000000000000";
process.env.RAZORPAY_KEY_SECRET="fictional-payment-secret";
const userId="111111111111111111111111",otherId="222222222222222222222222";
function response(){
  return {code:200,body:null,cookies:[],status(c){this.code=c;return this},json(body){this.body=body;return this},cookie(...args){this.cookies.push(args)},clearCookie(...args){this.cookies.push(args)}};
}
test("client email alone is rejected; verified claims determine account",async()=>{
  let filter,mutations;
  const users={findOneAndUpdate:async(f,m)=>{filter=f;mutations=m;return {_id:userId,name:m.$set.name,email:m.$setOnInsert.email,credits:100}}};
  const {googleAuth}=authHandlers({users,sign:()=>"test-token",verifyIdentity:async id=>{if(id!=="verified")throw new Error();return {uid:"verified-uid",email:"actual@example.test",name:"Actual"}}});
  let res=response();await googleAuth({body:{email:"victim@example.test"}},res);assert.equal(res.code,401);assert.equal(filter,undefined);
  res=response();await googleAuth({body:{idToken:"verified",email:"victim@example.test"}},res);
  assert.equal(res.code,200);assert.equal(filter.email,"actual@example.test");assert.equal(mutations.$set.firebaseUid,"verified-uid");assert.equal(res.cookies[0][2].httpOnly,true);assert.ok(!("firebaseUid" in res.body));
});
test("sessions reject old tokens, wrong audience, and forged signatures",()=>{
  assert.equal(verifySession(genToken(userId)).userId,userId);
  assert.throws(()=>verifySession(jwt.sign({userId},process.env.JWT_SECRET)));
  assert.throws(()=>verifySession(jwt.sign({userId},"untrusted",{issuer:"interviewiq",audience:"interviewiq-session-v2"})));
  assert.equal(cookieOptions().httpOnly,true);
});
test("cross-origin writes are rejected independently of CORS",()=>{
  const guard=originGuard(["https://allowed.example"]);let next=0;
  const req=(origin,method="POST")=>({method,get:k=>k==="Origin"?origin:undefined});
  let res=response();guard(req("https://evil.example"),res,()=>next++);assert.equal(res.code,403);assert.equal(next,0);
  guard(req("https://allowed.example"),response(),()=>next++);assert.equal(next,1);
});
test("pricing and signature validation ignores client-controlled pricing and rejects invalid input",()=>{
  assert.deepEqual(getPlan("basic"),{amount:100,credits:150});assert.equal(getPlan("__proto__"),null);
  const sig=createHmac("sha256",process.env.RAZORPAY_KEY_SECRET).update("order_test|pay_test").digest("hex");
  assert.equal(validSignature("order_test","pay_test",sig,process.env.RAZORPAY_KEY_SECRET),true);
  assert.equal(validSignature("order_test","pay_test","bad",process.env.RAZORPAY_KEY_SECRET),false);
  const record={planId:"basic",amount:100,credits:150,pricingVersion:1,razorpayOrderId:"order_test"};
  const actual={id:"pay_test",order_id:"order_test",status:"captured",captured:true,currency:"INR",amount:10000};
  assert.equal(isCaptured(actual,record),true);
  assert.equal(isCaptured({...actual,amount:1},record),false);
  assert.equal(isCaptured({...actual,captured:false},record),false);
  assert.equal(isCaptured(actual,{...record,credits:99999}),false);
  assert.equal(isCaptured(actual,{...record,pricingVersion:undefined}),false);
});
test("HTTP payment handlers reject other owners and credit matching payment exactly once; failed credit rolls back in transaction fixture",async()=>{
  let record,credits=100,failCredit=false,captured=true,amount=10000;
  const user=()=>({_id:userId,email:"test@example.test",name:"Test",credits});
  const matches=q=>record&&Object.entries(q).every(([k,v])=>record[k]===v);
  const query=value=>Object.assign(Promise.resolve(value),{session:async()=>value});
  const payments={
    async create(r){record={...r,_id:"p1"};return record},
    findOne(q){return query(matches(q)?record:null)},
    async findOneAndUpdate(q,update){if(!matches(q))return null;record={...record,...update.$set};return record;}
  };
  const users={findById:()=>query(user()),findByIdAndUpdate:async(_id,update)=>{if(failCredit)throw new Error("synthetic failure");credits+=update.$inc.credits;return user()}};
  const transact=async fn=>{const before={...record},old=credits;try{return await fn({})}catch(e){record=before;credits=old;throw e}};
  const gateway=()=>({orders:{create:async options=>({id:"order_test",amount:options.amount,currency:options.currency})},payments:{fetch:async()=>({id:"pay_test",order_id:"order_test",status:"captured",captured,currency:"INR",amount})}});
  const {createOrder,verifyPayment}=paymentHandlers({users,payments,transact,gateway});
  let res=response();await createOrder({userId,body:{planId:"basic",amount:1,credits:999999}},res);assert.equal(res.body.amount,10000);assert.equal(record.credits,150);
  const body={razorpay_order_id:"order_test",razorpay_payment_id:"pay_test",razorpay_signature:createHmac("sha256",process.env.RAZORPAY_KEY_SECRET).update("order_test|pay_test").digest("hex")};
  res=response();await verifyPayment({userId:otherId,body},res);assert.equal(res.code,404);assert.equal(credits,100);
  captured=false;res=response();await verifyPayment({userId,body},res);assert.equal(res.code,409);captured=true;
  amount=1;res=response();await verifyPayment({userId,body},res);assert.equal(res.code,409);amount=10000;
  failCredit=true;res=response();await verifyPayment({userId,body},res);assert.equal(res.code,503);assert.equal(record.status,"created");assert.equal(credits,100);
  failCredit=false;res=response();await verifyPayment({userId,body},res);assert.equal(res.code,200);assert.equal(credits,250);assert.equal(record.status,"paid");
  res=response();await verifyPayment({userId,body},res);assert.equal(res.body.replayed,true);assert.equal(credits,250);
});
test("ownership is enforced in report, finish and answer controllers",async()=>{
  const old=Interview.findOne;let seen=[];
  Interview.findOne=async q=>{seen.push(q);return null};
  const interviewId="333333333333333333333333";
  try{
    let res=response();await getInterviewReport({userId,params:{id:interviewId}},res);assert.equal(res.code,404);
    res=response();await finishInterview({userId,body:{interviewId}},res);assert.equal(res.code,404);
    res=response();await submitAnswer({userId,body:{interviewId,questionIndex:0,answer:"Test",timeTaken:3}},res);assert.equal(res.code,404);
    assert.deepEqual(seen,[ownedInterviewQuery(interviewId,userId),ownedInterviewQuery(interviewId,userId),ownedInterviewQuery(interviewId,userId)]);
  }finally{Interview.findOne=old}
});
test("AI output shape checked and score computed from bounded fields",()=>{
  assert.throws(()=>parseQuestions("Four?\nThree?\nTwo?\nOne?"));
  const questions=parseQuestions("One?\nTwo?\nThree?\nFour?\nFive?");
  assert.equal(questions.length,5);assert.equal(questions[4].timeLimit,120);
  assert.throws(()=>parseFeedback('{"status":"attempt","confidence":100,"communication":3,"correctness":2,"feedback":"bad"}'));
  assert.equal(parseFeedback('{"status":"attempt","confidence":3,"communication":4,"correctness":5,"finalScore":99,"feedback":"Example"}').score,4);
  assert.equal(safeResumeText("Contact demo@example.test +91 99999 99999"),"Contact [email removed] [number removed]");
});
test("PDF upload accepts a single PDF in memory, rejects spoofed content without calling AI",async()=>{
  const {default:express}=await import("express");
  const {upload}=await import("../middlewares/multer.js");
  const {analyzeResume}=await import("../controllers/interview.controller.js");
  const app=express();app.post("/upload",upload.single("resume"),(req,res)=>res.json({file:!!req.file,bytes:req.file?.buffer?.length||0}));
  app.post("/analyze",upload.single("resume"),analyzeResume);
  app.use((_e,_req,res,_next)=>res.status(400).json({message:"Upload rejected"}));
  const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
  try {
    const base="http://127.0.0.1:"+server.address().port;
    const data=new FormData();data.append("resume",new Blob(["%PDF-1.7"],{type:"application/pdf"}),"fictional.pdf");
    let result=await fetch(base+"/upload",{method:"POST",body:data});
    assert.equal(result.status,200);assert.deepEqual(await result.json(),{file:true,bytes:8});
    const spoof=new FormData();spoof.append("resume",new Blob(["not a pdf"],{type:"application/pdf"}),"fake.pdf");
    result=await fetch(base+"/analyze",{method:"POST",body:spoof});assert.equal(result.status,400);
  }finally{await new Promise(r=>server.close(r))}
});
test("interview debit and creation are a single transaction; failed creation restores the fixture balance",async()=>{
  const {createInterviewWithCredits}=await import("../services/interviewCredits.js");
  let credits=50,rows=[],fail=true;
  const users={findOneAndUpdate:async(q,update,{session})=>{assert.ok(session);if(credits<q.credits.$gte)return null;credits+=update.$inc.credits;return {_id:userId,credits}}};
  const interviews={create:async(list,{session})=>{assert.ok(session);if(fail)throw new Error("test failure");rows.push(list[0]);return [{_id:"demo",...list[0]}]}};
  const transact=async fn=>{const original=credits,oldRows=[...rows];try{return await fn({fixture:true})}catch(e){credits=original;rows=oldRows;throw e}};
  const go=()=>createInterviewWithCredits(userId,{questions:parseQuestions("One?\nTwo?\nThree?\nFour?\nFive?"),role:"Engineer",experience:"Fresher",mode:"Technical"},{users,interviews,transact});
  await assert.rejects(go());assert.equal(credits,50);assert.equal(rows.length,0);
  fail=false;assert.equal((await go()).debited.credits,0);assert.equal(rows.length,1);
  assert.equal(await go(),null);assert.equal(rows.length,1);
});
test("refusals and obvious keyboard mash bypass AI and always score zero",async()=>{
  const {evaluateAnswer}=await import("../services/answerEvaluation.js");
  const question="What is a database transaction?";
  for(const answer of ["I don't know","I don't know anything, I don't","IDK","No idea","sorry","asdfghjkl","blah blah","",question]){
    const r=await evaluateAnswer(question,answer,{ask:()=>{throw new Error("AI should not be called")}});
    assert.equal(r.score,0,answer);assert.equal(r.correctness,0,answer);
  }
});
test("unrelated, entirely wrong or instruction-injection answers cannot get high marks from confidence",async()=>{
  const {evaluateAnswer}=await import("../services/answerEvaluation.js");
  const q="What is DBMS normalization?";
  const evaluate=(answer,response)=>evaluateAnswer(q,answer,{ask:async messages=>{
    assert.match(messages[0].content,/untrusted text/);
    assert.equal(JSON.parse(messages[1].content).answer,answer);
    return JSON.stringify(response);
  }});
  for(const status of ["non_answer","irrelevant"]){
    const result=await evaluate("The sky is blue and I like pizza",{status,confidence:10,communication:10,correctness:10,feedback:"Not relevant."});assert.equal(result.score,0);
  }
  const incorrect=await evaluate("Normalization is downloading SQL",{status:"attempt",confidence:10,communication:10,correctness:0,feedback:"Incorrect."});
  assert.equal(incorrect.score,0);
  const partial=await evaluate("It reduces duplicates",{status:"attempt",confidence:10,communication:10,correctness:3,feedback:"Explain functional dependence."});assert.equal(partial.score,3);
  const valid=await evaluate("It organizes relations to reduce redundancy and anomalies using dependencies",{status:"attempt",confidence:9,communication:9,correctness:9,feedback:"Accurate and relevant."});assert.equal(valid.score,9);
  await assert.rejects(()=>evaluate("malformed",{confidence:10,communication:10,correctness:10,feedback:"Invalid shape."}));
});
test("five zero-score submissions produce a final report of exactly 0/10",async()=>{
  const originalFind=Interview.findOne,originalUpdate=Interview.updateOne;
  const interviewId="333333333333333333333333";
  Interview.findOne=async()=>({status:"Incompleted",questions:Array.from({length:5},(_,i)=>({question:"Q"+i,score:0,confidence:0,communication:0,correctness:0,feedback:"No relevant answer"}))});
  let update;
  Interview.updateOne=async(q,u)=>{update=u;return {matchedCount:1}};
  try{
    const res=response();await finishInterview({userId,body:{interviewId}},res);
    assert.equal(res.code,200);assert.equal(res.body.finalScore,0);assert.equal(update.$set.finalScore,0);assert.ok(res.body.questionWiseScore.every(q=>q.score===0));
  }finally{Interview.findOne=originalFind;Interview.updateOne=originalUpdate}
});
test("pre-answer rubric generation validates distinct criteria and retains order",async()=>{
  const {buildRubrics}=await import("../services/rubricEvaluation.js");
  const question="What is atomicity?";
  const fixture={criteria:["All or nothing transaction","Rollback on failure","Prevent partial updates"],referenceAnswer:"Atomicity ensures all operations commit together or roll back on failure."};
  const result=await buildRubrics([question],{ask:async messages=>{
    assert.deepEqual(JSON.parse(messages[1].content),[question]);assert.match(messages[0].content,/BEFORE/);
    return JSON.stringify([fixture]);
  }});
  assert.equal(result[0].version,"concept-rubric-v1");assert.deepEqual(result[0].criteria,fixture.criteria);
  await assert.rejects(()=>buildRubrics([question],{ask:async()=>JSON.stringify([{...fixture,criteria:["Same","Same","Same"]}])}));
});
test("rubric gives full/half/no concept marks and refuses invented evidence, independent of AI finalScore",async()=>{
  const {calculateRubricGrade,evaluateRubricAnswer}=await import("../services/rubricEvaluation.js");
  const rubric={criteria:["All or nothing","Rollback on failure","Prevent partial updates"],referenceAnswer:"All operations are committed together or rolled back."};
  const answer="All or nothing. A failure causes rollback. Partial updates are prevented.";
  const criterion=(index,level,evidence,reason="Demonstrated")=>({index,level,evidence,reason});
  const raw={status:"attempt",criteria:[criterion(0,2,"All or nothing"),criterion(1,2,"failure causes rollback"),criterion(2,2,"Partial updates are prevented")],clarity:1,structure:1,feedback:"Accurate answer",finalScore:100};
  const perfect=calculateRubricGrade(rubric,answer,JSON.stringify(raw));assert.equal(perfect.score,10);assert.equal(perfect.grading.content,8);
  const partial=calculateRubricGrade(rubric,answer,JSON.stringify({...raw,criteria:[raw.criteria[0],criterion(1,1,"failure causes rollback"),criterion(2,0,"","Missing")],clarity:.5,structure:1}));
  assert.equal(partial.score,6);assert.deepEqual(partial.grading.criteria.map(c=>c.marks),[3,1.5,0]);
  const fake=calculateRubricGrade(rubric,"I like pizza",JSON.stringify(raw));assert.equal(fake.score,0);assert.ok(fake.grading.criteria.every(c=>c.marks===0));
  const missing=await evaluateRubricAnswer("What is atomicity?",rubric,"I don't know",{ask:()=>{throw new Error("Do not send refusals to AI")}});assert.equal(missing.score,0);assert.equal(missing.grading.content,0);
  const unrelated=calculateRubricGrade(rubric,answer,JSON.stringify({...raw,status:"irrelevant"}));assert.equal(unrelated.score,0);
  assert.throws(()=>calculateRubricGrade(rubric,answer,JSON.stringify({...raw,clarity:10})));
});

test("answers acknowledge only; unfinished reports are blocked; final reports redact internal grading",async()=>{
  const originalFind=Interview.findOne,originalSave=Interview.findOneAndUpdate,originalUpdate=Interview.updateOne;
  const interviewId="333333333333333333333333";
  const rubric={version:"concept-rubric-v1",criteria:["All operations commit","Rollback","No partial updates"],referenceAnswer:"Both operations succeed or both are rolled back."};
  const detail={version:"concept-rubric-v1",criteria:[{criterion:"Rollback",max:3,marks:3}],content:8,clarity:1,structure:1,referenceAnswer:rubric.referenceAnswer};
  const interview={status:"Incompleted",finalScore:0,questions:Array.from({length:5},(_,i)=>({question:"Question "+i,timeLimit:60,rubric}))};
  let stored;
  Interview.findOne=async()=>interview;
  Interview.findOneAndUpdate=async(_query,update)=>{
    stored=update.$set;
    for(const [name,val] of Object.entries(stored))interview.questions[0][name.split(".").at(-1)]=val;
    return interview;
  };
  Interview.updateOne=async(_query,update)=>{Object.assign(interview,update.$set);return {matchedCount:1}};
  try{
    let res=response();await submitAnswer({userId,body:{interviewId,questionIndex:0,answer:"I don't know",timeTaken:5}},res);
    assert.equal(res.code,200);assert.equal(res.body.recorded,true);
    assert.ok(!("score" in res.body)&&!("grading" in res.body));assert.equal(stored["questions.0.score"],0);
    assert.ok(stored["questions.0.grading"].criteria.length===3);
    res=response();await submitAnswer({userId,body:{interviewId,questionIndex:0,answer:"I don't know",timeTaken:5}},res);
    assert.equal(res.body.recorded,true);assert.ok(!("grading" in res.body));
    res=response();await getInterviewReport({userId,params:{id:interviewId}},res);assert.equal(res.code,409);assert.ok(!("questionWiseScore" in res.body));
    res=response();await finishInterview({userId,body:{interviewId}},res);assert.equal(res.code,409);
    for(const q of interview.questions.slice(1))Object.assign(q,{score:10,confidence:10,communication:10,correctness:10,feedback:"Correct answer.",grading:detail});
    res=response();await finishInterview({userId,body:{interviewId}},res);assert.equal(res.code,200);assert.equal(res.body.finalScore,8);assert.equal(res.body.questionWiseScore[1].referenceAnswer,rubric.referenceAnswer);
    assert.ok(res.body.questionWiseScore.every(q=>!("rubric" in q)&&!("grading" in q)&&!("criteria" in q)));
    res=response();await getInterviewReport({userId,params:{id:interviewId}},res);assert.equal(res.code,200);assert.equal(res.body.finalScore,8);assert.ok(res.body.questionWiseScore.every(q=>!("grading" in q)&&!("rubric" in q)));
  }finally{Interview.findOne=originalFind;Interview.findOneAndUpdate=originalSave;Interview.updateOne=originalUpdate}
});
