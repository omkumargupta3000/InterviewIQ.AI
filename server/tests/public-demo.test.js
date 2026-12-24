import test from "node:test";
import assert from "node:assert/strict";
import {QUESTIONS} from "../../client/public/demo/questions.js";
import {readFileSync} from "node:fs";
import {calculateRubricGrade,validateRubric} from "../services/rubric-core.js";

test("the public demo runs exactly the same rubric arithmetic as the real server",()=>{
  assert.equal(QUESTIONS.length,5);
  let partial=0;
  for(const q of QUESTIONS){
    validateRubric(q.rubric);
    const grades=q.examples.map(a=>calculateRubricGrade(q.rubric,a.answer,JSON.stringify(a.grade)));
    assert.equal(grades[0].score,10);
    assert.ok(grades[1].score>0&&grades[1].score<10);
    partial+=grades[1].score;
    assert.equal(grades[2].score,0);
    assert.equal(grades[3].score,0);
    assert.equal(grades[2].grading.clarity,0);
    assert.equal(grades[2].grading.structure,0);
  }
  assert.ok(partial/5>0&&partial/5<10);
});

test("public preview scoring core is byte-identical to the server core",()=>{
  assert.equal(readFileSync(new URL("../services/rubric-core.js",import.meta.url),"utf8"),readFileSync(new URL("../../client/public/demo/rubric-core.js",import.meta.url),"utf8"));
});
