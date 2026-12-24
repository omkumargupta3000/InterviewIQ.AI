import {QUESTIONS} from "./questions.js";
import {calculateRubricGrade,validateRubric} from "./rubric-core.js";

const app=document.querySelector("#app");
let current=0;
let results=[];

function node(tag,className,text){
  const el=document.createElement(tag);
  if(className)el.className=className;
  if(text!==undefined)el.textContent=text;
  return el;
}
function add(parent,...children){parent.append(...children);return parent;}
function button(label,fn,primary=true){const el=node("button",primary?"primary":"secondary",label);el.type="button";el.addEventListener("click",fn);return el;}
function value(number){return Number(number).toFixed(1);}
function panel(stage){const container=node("div","panel");app.closest("main").dataset.stage=stage;app.replaceChildren(container);return container;}
function updateFocus(el){el.tabIndex=-1;el.focus({preventScroll:true});window.scrollTo(0,0);}
function scoreHead(score,label,feedback){
  const head=node("div","score-head");
  const total=add(node("div"),node("span",null,label),node("strong",null,value(score)+" / 10"));
  return add(head,total,node("p",null,feedback));
}
function renderGrade(parent,grade){
  const grid=node("div","grade-grid");
  grade.grading.criteria.forEach(criterion=>{
    const card=node("div","criterion");
    const reason=node("p",null,criterion.reason);
    if(criterion.evidence)reason.append(node("q",null,criterion.evidence));
    add(card,node("h3",null,criterion.criterion),node("span","mark",value(criterion.marks)+" / "+criterion.max),reason);
    grid.append(card);
  });
  const delivery=add(node("div","delivery"),node("span",null,"Content "+value(grade.grading.content)+"/8"),node("span",null,"Clarity "+value(grade.grading.clarity)+"/1"),node("span",null,"Structure "+value(grade.grading.structure)+"/1"));
  const reference=add(node("div","reference"),node("strong",null,"Reference answer: "),document.createTextNode(grade.grading.referenceAnswer));
  add(parent,grid,delivery,reference);
}
function start(){
  const root=panel("intro");
  const heading=node("h2",null,"Five-question technical practice");
  add(root,heading,node("p","hint","Choose a sample response for each question, then inspect why it earns marks. Try incorrect or partial responses to see the score change."),node("p",null,"Scoring: content 8 points (3 + 3 + 2), clarity 1, structure 1. If there is no correct content, both delivery scores are zero."),add(node("div","actions"),button("Start practice",showQuestion)));
}
function showQuestion(){
  const item=QUESTIONS[current];
  const root=panel("question");
  const progress=node("div","progress");const bar=node("span");bar.style.width=(current/QUESTIONS.length*100)+"%";progress.append(bar);
  progress.setAttribute("role","progressbar");progress.setAttribute("aria-label","Interview practice progress");progress.setAttribute("aria-valuemin","0");progress.setAttribute("aria-valuemax",String(QUESTIONS.length));progress.setAttribute("aria-valuenow",String(current));
  const heading=node("h2",null,item.prompt);
  const steps=node("ol","question-steps");steps.setAttribute("aria-label","Question progress");
  QUESTIONS.forEach((_,index)=>{const step=node("li",index<current?"done":null,String(index+1));if(index===current)step.setAttribute("aria-current","step");steps.append(step);});
  add(root,add(node("div","meta"),node("span",null,"Question "+(current+1)+" of "+QUESTIONS.length),node("span","chip",item.topic)),progress,steps,heading,node("p","hint","Choose an example answer. The pre-reviewed classification is used only for the scoring demonstration."));
  const choices=node("div","choices");const gradeButton=button("Grade selected answer",()=>{
    const index=Number(choices.querySelector("input:checked").value);
    const chosen=item.examples[index];
    const grade=calculateRubricGrade(item.rubric,chosen.answer,JSON.stringify(chosen.grade));
    results.push({item,chosen,grade});
    showFeedback();
  });
  gradeButton.disabled=true;
  item.examples.forEach((choice,index)=>{
    const label=node("label","choice");
    const radio=node("input");radio.type="radio";radio.name="answer";radio.value=String(index);
    radio.addEventListener("change",()=>{gradeButton.disabled=false;});
    add(label,radio,add(node("span"),node("strong",null,"Response "+(index+1)),document.createTextNode(choice.answer)));
    choices.append(label);
  });
  add(root,choices,add(node("div","actions"),button("Restart",restart,false),gradeButton));updateFocus(heading);
}
function showFeedback(){
  const result=results.at(-1);
  const root=panel("feedback");const heading=node("h2",null,"Question "+(current+1)+" feedback");
  add(root,heading,node("p","hint",result.item.prompt),node("p",null,"Selected: "+result.chosen.answer),scoreHead(result.grade.score,"Question score",result.grade.feedback));
  renderGrade(root,result.grade);
  add(root,add(node("div","actions"),button("Restart",restart,false),button(current===QUESTIONS.length-1?"View final report":"Next question",()=>{current++;current===QUESTIONS.length?showReport():showQuestion();})));updateFocus(heading);
}
function showReport(){
  const root=panel("report");const heading=node("h2",null,"Your practice report");
  const average=results.reduce((sum,r)=>sum+r.grade.score,0)/results.length;
  add(root,heading,node("p","hint","Arithmetic mean of all five sample-answer scores."),scoreHead(average,"Overall score","The result explains the chosen examples; it does not assess you personally."));
  results.forEach((r,index)=>{
    const detail=node("details","report-item");detail.open=index===0;detail.append(node("summary",null,"Q"+(index+1)+" · "+r.item.topic+" · "+value(r.grade.score)+"/10"),node("h3",null,r.item.prompt),node("p","answer","Selected: "+r.chosen.answer));
    renderGrade(detail,r.grade);root.append(detail);
  });
  const print=button("Print / save PDF",()=>{root.querySelectorAll("details").forEach(d=>{d.open=true});window.print();},false);
  add(root,add(node("div","actions"),print,button("Try different answers",restart)));updateFocus(heading);
}
function restart(){current=0;results=[];showQuestion();}
QUESTIONS.forEach(q=>validateRubric(q.rubric));
start();
