import assert from "node:assert/strict";
import { test } from "node:test";
import { statSync } from "node:fs";
import { catalog } from "../lib/catalog";
import { pairFor, makeQuiz } from "../lib/practice";

test("comparison uses unique known candidates or a catalog counterpart", () => {
  assert.deepEqual(pairFor([]), ["Cirrus","Cirrostratus"]);
  assert.deepEqual(pairFor(["", "Cirrus","Cirrus","Stratus"]), ["Cirrus","Stratus"]);
  for (const {name} of catalog) {
    const [left,right] = pairFor([name]);
    assert.equal(left,name);
    assert.notEqual(left,right);
    assert.ok(catalog.some(c => c.name === right));
  }
});

test("five questions, four choices, one answer and both selected genera", () => {
  const pair = ["Cumulonimbus","Cirrocumulus"];
  for (const focus of [[], pair]) {
    const quiz = makeQuiz(focus);
    assert.equal(quiz.length,5);
    assert.equal(quiz.filter(q => q.image.includes("/practice/")).length,3);
    assert.equal(new Set(quiz.map(q => q.answer.name)).size,5);
    for (const q of quiz) {
      assert.equal(q.choices.length,4);
      assert.equal(new Set(q.choices).size,4);
      assert.ok(q.choices.includes(q.answer.name));
    }
    for (const name of focus) {
      const q = quiz.find(q => q.answer.name === name);
      assert.ok(q && focus.every(option => q.choices.includes(option)));
    }
  }
});

test("each genus has a catalog and a practice photo", () => {
  for (const {name} of catalog) {
    for (const dir of ["","practice/"]) {
      assert.ok(statSync("public/clouds/"+dir+name.toLowerCase()+".webp").size > 1000);
    }
  }
});
