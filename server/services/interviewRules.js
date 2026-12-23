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
export function zeroFeedback(feedback){
  return {confidence:0,communication:0,correctness:0,score:0,feedback};
}
const normalize=text=>String(text).toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9]+/g," ").trim();
export function nonAnswerFeedback(answer,question=""){
  if(!answer.trim())return "You did not submit an answer.";
  const normalized=normalize(answer);
  if(normalized&&normalized===normalize(question))return "Repeating the question is not an answer. Explain the concept.";
  const refusal=/^(?:(?:i (?:dont|do not)(?: (?:know(?: (?:anything|the answer|this|that|it))?|understand|remember))?|i (?:have no idea|am not sure|m not sure|cannot answer|cant answer)|not sure|no idea|dont know|do not know|idk|pass|skip|sorry|nothing|no answer|n a|na)(?:\s+|$))+$/;
  // Permit short valid technical terms or equations; no arbitrary minimum word count.
  if(refusal.test(normalized)||/^(?:asdf(?:ghjkl)?|qwerty(?:uiop)?|zxcvbnm|blah|blabla|haha)(?:\s*(?:asdf(?:ghjkl)?|qwerty(?:uiop)?|zxcvbnm|blah|blabla|haha))*$/.test(normalized)||/^(.)\1{3,}$/.test(normalized))
    return "No relevant answer was provided. Explain a correct concept to earn credit.";
  return null;
}
export function parseFeedback(raw){
  const obj=JSON.parse(raw);
  const keys=["confidence","communication","correctness"];
  if(!obj||!["non_answer","irrelevant","attempt"].includes(obj.status)||keys.some(k=>typeof obj[k]!=="number"||!Number.isFinite(obj[k])||obj[k]<0||obj[k]>10)||!validText(obj.feedback,500))throw new Error("Invalid interview feedback");
  if(obj.status!=="attempt"||obj.correctness===0)return zeroFeedback(obj.feedback);
  // Correctness caps overall marks: confident delivery cannot rescue wrong content.
  const average=Math.round(keys.reduce((s,k)=>s+obj[k],0)/3);
  return {confidence:obj.confidence,communication:obj.communication,correctness:obj.correctness,score:Math.min(average,Math.floor(obj.correctness)),feedback:obj.feedback};
}
export function safeResumeText(text){
  return text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,"[email removed]").replace(/(?:\+?\d[\d ()-]{8,}\d)/g,"[number removed]").replace(/\s+/g," ").trim().slice(0,24000);
}
export function ownedInterviewQuery(id,userId){return {_id:id,userId};}
