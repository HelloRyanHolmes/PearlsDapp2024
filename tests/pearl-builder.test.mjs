import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initial,categories,choices,variants,normalize,change,randomize,filesFor} from '../app/build-a-pearl/builderLogic.mjs';

const layers=JSON.parse(fs.readFileSync(new URL('../public/pearl-studio/layers.json',import.meta.url),'utf8'));
test('original initial trait composition and layer ordering is unchanged',()=>{
  assert.deepEqual(categories,['Background','Body','Emotion','Clothes','Ears','Eyewear','Hair','Hand']);
  assert.deepEqual(filesFor(layers,initial),['l0-2.webp','l1-0.webp','l5-0.webp','l2-1.webp','l3-7.webp','l6-1.webp','l7-4.webp','l8-13.webp']);
  assert.deepEqual(normalize(layers,initial),initial);
});
test('body-specific hand and emotion mappings remain exact, invalid hand returns None',()=>{
  let state=change(layers,initial,'Hand','Music');
  state=change(layers,state,'Body','Pale');
  assert.equal(state.Hand,'None');
  assert.equal(variants(layers,state,'Emotion').Arrogant,'l4-0.webp');
  state=change(layers,state,'Body','Black');
  assert.equal(variants(layers,state,'Emotion').Arrogant,'l5-0.webp');
  assert.ok(!choices(layers,state,'Body').includes('None'));
  assert.ok(!choices(layers,state,'Emotion').includes('None'));
  assert.ok(choices(layers,state,'Background').includes('None'));
});
test('randomized combinations preserve body dependencies and valid trait choices',()=>{
  for(let n=0;n<1000;n++){
    const selection=randomize(layers);
    for(const key of categories)assert.ok(choices(layers,selection,key).includes(selection[key]));
    for(const file of filesFor(layers,selection))assert.ok(fs.existsSync(new URL('../public/pearl-studio/'+file,import.meta.url)));
  }
});
test('every original full-resolution trait has a corresponding thumbnail and is available with original name',()=>{
  const files=Object.values(layers).flatMap(Object.values);
  assert.equal(files.length,160);
  assert.equal(new Set(files).size,160);
  for(const file of files){
    assert.ok(fs.existsSync(new URL('../public/pearl-studio/'+file,import.meta.url)));
    assert.ok(fs.existsSync(new URL('../public/pearl-studio/thumbs/'+file,import.meta.url)));
  }
  for(const body of Object.keys(layers.Body)){
    const state={...initial,Body:body};
    for(const key of categories){
      for(const value of choices(layers,state,key))assert.doesNotThrow(()=>change(layers,normalize(layers,state),key,value));
    }
  }
});
