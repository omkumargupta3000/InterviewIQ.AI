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
