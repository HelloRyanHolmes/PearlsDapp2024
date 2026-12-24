import test from 'node:test';
import assert from 'node:assert/strict';
import {SIZE, PEARLS, OVERLAYS, nftImagePath,fitImage} from '../app/pearls/overlays/overlayLogic.mjs';
import fs from 'node:fs';
import path from 'node:path';

test('NFT lookup only uses fixed verified Pearls collection and uint256 IDs',()=>{
  assert.equal(nftImagePath(' 5251 '),'/api/nft-art/'+PEARLS+'/5251');
  for(const token of ['','-1','1.2','1e3','../100','00','0x10',String(2n**256n)]) assert.throws(()=>nftImagePath(token));
  assert.equal(nftImagePath(String(2n**256n-1n)).split('/').at(-1),String(2n**256n-1n));
});
test('preserve square and non-square art aspect ratio inside exact output size',()=>{
  assert.deepEqual(fitImage(SIZE,SIZE),[0,0,SIZE,SIZE]);
  assert.deepEqual(fitImage(1000,500),[0,502,2008,1004]);
  assert.deepEqual(fitImage(500,1000),[502,0,1004,2008]);
  assert.throws(()=>fitImage(0,500));
});
test('all nine exact original PNG choices are packaged and 2008 square with alpha',()=>{
  assert.equal(new Set(OVERLAYS).size,9);
  for(const name of OVERLAYS){
    const p=new URL('../public/pearls-info/overlays/'+name+'.png',import.meta.url);
    const bytes=fs.readFileSync(p);
    assert.equal(bytes.subarray(1,4).toString(),'PNG');
    assert.equal(bytes.readUInt32BE(16),SIZE);
    assert.equal(bytes.readUInt32BE(20),SIZE);
    assert.equal(bytes[25],6);
  }
});
