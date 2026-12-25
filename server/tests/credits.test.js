import test from "node:test";
import assert from "node:assert/strict";
import {authHandlers} from "../controllers/auth.controller.js";
import {grantOwnerDemoCredits} from "../services/ownerDemoCredits.js";

function response(){
 return {code:200,body:null,status(c){this.code=c;return this},json(body){this.body=body;return this},cookie(){}};
}
const identity={uid:"verified-owner",email:"owner@example.test",name:"Owner"};
const accountId="111111111111111111111111";
test("new account gets exactly 100; repeat login, refresh and existing balances do not reset credits",async()=>{
 let user;
 const users={async findOneAndUpdate(filter,update){
  assert.equal(filter.email,identity.email);
  if(!user)user={_id:accountId,...update.$setOnInsert,...update.$set};
  else Object.assign(user,update.$set);
  return user;
 }};
 const {googleAuth}=authHandlers({users,verifyIdentity:async()=>identity,sign:()=>"test-token"});
 const signIn=async()=>{const res=response();await googleAuth({body:{idToken:"verified"}},res);return res.body.credits};
 const initial=await Promise.all([signIn(),signIn()]);assert.deepEqual(initial,[100,100]);
 user.credits=50;assert.equal(await signIn(),50);
 user.credits=0;assert.equal(await signIn(),0);
 user.credits=350;assert.equal(await signIn(),350);
});
test("owner demo grant is idempotent under repeated and concurrent attempts; preserves paid/positive balances",async()=>{
 const identityInput={userId:accountId,email:identity.email,firebaseUid:identity.uid};
 let user={_id:accountId,email:identity.email,firebaseUid:identity.uid,credits:0};
 const users={async findOneAndUpdate(filter,update){
  for(const key of ["_id","email","firebaseUid","credits"])if(filter[key]!==user[key])return null;
  if("ownerDemoGrantedAt" in user)return null;
  assert.deepEqual(filter.ownerDemoGrantedAt,{$exists:false});
  user={...user,credits:user.credits+update.$inc.credits,...update.$set};return {...user};
 }};
 const grants=await Promise.all([grantOwnerDemoCredits(identityInput,users),grantOwnerDemoCredits(identityInput,users)]);
 assert.equal(grants.filter(Boolean).length,1);assert.equal(user.credits,100);assert.ok(user.ownerDemoGrantedAt instanceof Date);
 user.credits=0;assert.equal(await grantOwnerDemoCredits(identityInput,users),null);
 user={_id:accountId,email:identity.email,firebaseUid:identity.uid,credits:250};assert.equal(await grantOwnerDemoCredits(identityInput,users),null);assert.equal(user.credits,250);
 user.credits=0;assert.equal(await grantOwnerDemoCredits({...identityInput,firebaseUid:"other"},users),null);assert.equal(user.credits,0);
 assert.throws(()=>grantOwnerDemoCredits({...identityInput,firebaseUid:""},users));
});

test("same owner and request ID debits once across concurrent/retried setup attempts",async()=>{
 const {createInterviewWithCredits,interviewAttemptId}=await import("../services/interviewCredits.js");
 const requestId="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
 const id=interviewAttemptId(accountId,requestId);
 assert.equal(id.length,24);
 assert.equal(interviewAttemptId(accountId,requestId),id);
 assert.notEqual(interviewAttemptId("other",requestId),id);
 let credits=100,rows=new Map(),queue=Promise.resolve();
 const user=()=>({_id:accountId,credits,name:"Owner"});
 const users={
  findById:()=>({session:async()=>user()}),
  findOneAndUpdate:async(filter,update)=>{if(credits<filter.credits.$gte)return null;credits+=update.$inc.credits;return user()}
 };
 const interviews={
  findOne:query=>({session:async()=>rows.get(query._id)??null}),
  create:async([row])=>{assert.equal(rows.has(row._id),false);rows.set(row._id,row);return [row]}
 };
 // Serialize a transaction fixture to model MongoDB's same-document write conflict retry.
 const transact=fn=>{const result=queue.then(()=>fn({}));queue=result.catch(()=>{});return result};
 const deps={users,interviews,transact};
 const first=()=>createInterviewWithCredits(accountId,{_id:id,questions:[]},deps);
 const result=await Promise.all([first(),first(),first()]);
 assert.equal(rows.size,1);assert.equal(credits,50);
 assert.ok(result.every(r=>r.interview._id===id));
 const newId=interviewAttemptId(accountId,"aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeef");
 assert.ok(await createInterviewWithCredits(accountId,{_id:newId,questions:[]},deps));assert.equal(credits,0);
 assert.equal((await first()).debited.credits,0);assert.equal(rows.size,2);
});

test("retry of committed interview returns safe question data even when credits have been spent",async()=>{
 const {generateQuestion}=await import("../controllers/interview.controller.js");
 const {interviewAttemptId}=await import("../services/interviewCredits.js");
 const {default:User}=await import("../models/user.model.js");
 const {default:Interview}=await import("../models/interview.model.js");
 const requestId="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
 const id=interviewAttemptId(accountId,requestId);
 const oldUser=User.findById,oldInterview=Interview.findOne;
 try{
  User.findById=async value=>{assert.equal(value,accountId);return {name:"Owner",credits:0}};
  Interview.findOne=async query=>{
   assert.deepEqual(query,{_id:id,userId:accountId});
   return {_id:id,status:"Incompleted",questions:[{question:"Question?",difficulty:"easy",timeLimit:60,_id:"q1",rubric:{private:true}}]};
  };
  const res=response();
  await generateQuestion({userId:accountId,body:{role:"Developer",experience:"Fresher",mode:"Technical",requestId}},res);
  assert.equal(res.code,200);assert.equal(res.body.interviewId,id);assert.equal(res.body.creditsLeft,0);
  assert.deepEqual(Object.keys(res.body.questions[0]),["question","difficulty","timeLimit","_id"]);
 }finally{User.findById=oldUser;Interview.findOne=oldInterview;}
});
