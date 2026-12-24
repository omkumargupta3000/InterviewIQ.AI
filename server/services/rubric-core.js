// Pure rubric arithmetic. The server uses model-provided semantic grades;
// this public demo uses human-reviewed examples. No network or secrets here.
const validText=(value,max)=>typeof value==="string"&&value.length<=max&&value.trim().length>0;
const zeroFeedback=feedback=>({confidence:0,communication:0,correctness:0,score:0,feedback});
export const RUBRIC_VERSION="concept-rubric-v1";
export const WEIGHTS=Object.freeze([3,3,2]);
const levels=Object.freeze([0,1,2]); // missing, partial, full
const textKey=s=>s.normalize("NFKC").replace(/\s+/g," ").trim().toLowerCase();
export function validateRubric(raw){
  if(!raw||!Array.isArray(raw.criteria)||raw.criteria.length!==3||!raw.criteria.every(c=>validText(c,220))||new Set(raw.criteria.map(textKey)).size!==3||!validText(raw.referenceAnswer,800))throw new Error("Invalid marking scheme");
  return {version:RUBRIC_VERSION,criteria:raw.criteria.map(c=>c.trim()),referenceAnswer:raw.referenceAnswer.trim()};
}
function evidencePresent(answer,evidence){
  if(!validText(evidence,350))return false;
  const e=textKey(evidence);
  return e.length>0&&textKey(answer).includes(e);
}
export function zeroRubricGrade(rubric,feedback){
  const r=validateRubric(rubric);
  return {...zeroFeedback(feedback),grading:{version:RUBRIC_VERSION,criteria:r.criteria.map((criterion,i)=>({criterion,max:WEIGHTS[i],marks:0,level:"missing",evidence:"",reason:feedback})),content:0,clarity:0,structure:0,referenceAnswer:r.referenceAnswer}};
}
export function calculateRubricGrade(rubric,answer,raw){
  const r=validateRubric(rubric),obj=JSON.parse(raw);
  if(!obj||!["attempt","irrelevant","non_answer"].includes(obj.status)||!validText(obj.feedback,500))throw new Error("Invalid grade");
  if(obj.status!=="attempt")return zeroRubricGrade(r,obj.feedback);
  if(!Array.isArray(obj.criteria)||obj.criteria.length!==3||![0,.5,1].includes(obj.clarity)||![0,.5,1].includes(obj.structure))throw new Error("Invalid grade dimensions");
  const criteria=r.criteria.map((criterion,i)=>{
    const row=obj.criteria[i];
    if(!row||row.index!==i||!levels.includes(row.level)||typeof row.evidence!=="string"||row.evidence.length>350||!validText(row.reason,300))throw new Error("Invalid criterion grade");
    let level=row.level,reason=row.reason,evidence=row.evidence;
    // No awarded concept marks without text actually present in the candidate's response.
    if(level>0&&!evidencePresent(answer,evidence)){level=0;reason="No verifiable evidence in the answer for this criterion.";evidence="";}
    if(level===0)evidence="";
    return {criterion,max:WEIGHTS[i],marks:WEIGHTS[i]*level/2,level:["missing","partial","full"][level],evidence,reason};
  });
  const content=criteria.reduce((sum,c)=>sum+c.marks,0);
  // Delivery marks cannot rescue an answer with no accurate/relevant content.
  const clarity=content>0?obj.clarity:0,structure=content>0?obj.structure:0;
  return {score:content+clarity+structure,correctness:content/8*10,confidence:clarity*10,communication:structure*10,feedback:content===0?"No correct, relevant concept was demonstrated. "+obj.feedback.slice(0,400):obj.feedback,grading:{version:RUBRIC_VERSION,criteria,content,clarity,structure,referenceAnswer:r.referenceAnswer}};
}
