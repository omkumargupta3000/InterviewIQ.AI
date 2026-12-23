export function validText(value,max,optional=false){
  return typeof value==="string"&&value.length<=max&&(optional||value.trim().length>0);
}
export function validList(value){
  return Array.isArray(value)&&value.length<=30&&value.every(v=>validText(v,400));
}
export function parseQuestions(raw){
  if(typeof raw!=="string")throw new Error("Invalid question response");
  const lines=raw.split("\n").map(q=>q.trim()).filter(Boolean);
  if(lines.length!==5||lines.some(q=>!validText(q,400))||new Set(lines).size!==5)throw new Error("Expected five unique questions");
  return lines.map((question,index)=>({question,difficulty:["easy","easy","medium","medium","hard"][index],timeLimit:[60,60,90,90,120][index]}));
}
export function parseFeedback(raw){
  const obj=JSON.parse(raw);
  const keys=["confidence","communication","correctness"];
  if(!obj||keys.some(k=>typeof obj[k]!=="number"||!Number.isFinite(obj[k])||obj[k]<0||obj[k]>10)||!validText(obj.feedback,500))throw new Error("Invalid interview feedback");
  return {confidence:obj.confidence,communication:obj.communication,correctness:obj.correctness,score:Math.round(keys.reduce((s,k)=>s+obj[k],0)/3),feedback:obj.feedback};
}
export function safeResumeText(text){
  return text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,"[email removed]").replace(/(?:\+?\d[\d ()-]{8,}\d)/g,"[number removed]").replace(/\s+/g," ").trim().slice(0,24000);
}
export function ownedInterviewQuery(id,userId){return {_id:id,userId};}
