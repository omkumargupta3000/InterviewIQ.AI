import jwt from "jsonwebtoken";
const session = { algorithm: "HS256", issuer: "interviewiq", audience: "interviewiq-session-v2" };
export function genToken(userId) {
  return jwt.sign({userId: String(userId)}, process.env.JWT_SECRET,{...session,expiresIn:"7d"});
}
export function verifySession(token) {
  return jwt.verify(token,process.env.JWT_SECRET,{algorithms:[session.algorithm],issuer:session.issuer,audience:session.audience});
}
export function cookieOptions() {
  const production=process.env.NODE_ENV==="production";
  return {httpOnly:true,secure:production,sameSite:production?"none":"lax",path:"/"};
}
export default genToken;
