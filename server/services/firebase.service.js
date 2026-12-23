import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
export async function verifyGoogleIdentity(idToken) {
  if(typeof idToken!=="string"||idToken.length>8192||!idToken)throw new Error("Invalid identity token");
  if(process.env.FIREBASE_AUTH_EMULATOR_HOST)throw new Error("Firebase emulator identities are not accepted");
  const projectId=process.env.FIREBASE_PROJECT_ID;
  if(!projectId)throw new Error("Firebase project not configured");
  const app=getApps().find(a=>a.name==="interviewiq")||initializeApp({projectId},"interviewiq");
  const claims=await getAuth(app).verifyIdToken(idToken);
  if(claims.email_verified!==true||claims.firebase?.sign_in_provider!=="google.com"||typeof claims.email!=="string"||!claims.uid)throw new Error("Verified Google identity required");
  return {uid:claims.uid,email:claims.email.toLowerCase(),name:String(claims.name||claims.email).slice(0,120)};
}
