import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import config from '../next.config.mjs';

const require=createRequire(import.meta.url);
const {unstable_getResponseFromNextConfig,getRedirectUrl,getRewrittenUrl}=require('next/experimental/testing/server');
async function response(host,path){
  return unstable_getResponseFromNextConfig({
    url:'https://'+host+path,headers:{host},nextConfig:config
  });
}
test('legacy exact host old generator paths temporarily redirect to new overlays',async()=>{
  for(const path of ['/generator','/generator/old-section']){
    const res=await response('pearls.tacotribe.shop',path);
    assert.equal(res.status,307);
    assert.equal(getRedirectUrl(res),'https://oysterbar.tacotribe.shop/pearls/overlays');
  }
});
test('preserve Next.js trailing-slash normalization before the reversible cross-host redirect',async()=>{
  for(const path of ['/generator/','/generator/old-section/','/about/']){
    const first=await response('pearls.tacotribe.shop',path);
    assert.equal(first.status,308);
    const normalized=new URL(getRedirectUrl(first));
    assert.equal(normalized.hostname,'pearls.tacotribe.shop');
    assert.equal(normalized.pathname,path.slice(0,-1));
    const second=await response(normalized.hostname,normalized.pathname);
    assert.equal(second.status,307);
    assert.equal(getRedirectUrl(second),'https://oysterbar.tacotribe.shop/pearls'+(path.startsWith('/generator')?'/overlays':''));
  }
});
test('legacy exact host root and old information paths temporarily redirect to new overview',async()=>{
  for(const path of ['/','/home','/about','/burn','/home/extra']){
    const res=await response('pearls.tacotribe.shop',path);
    assert.equal(res.status,307);
    assert.equal(getRedirectUrl(res),'https://oysterbar.tacotribe.shop/pearls');
  }
});
test('canonical Oyster Bar and similarly named hosts do not redirect',async()=>{
  for(const host of ['oysterbar.tacotribe.shop','www.pearls.tacotribe.shop','pearls.tacotribe.shop.evil.example','dapps.tacotribe.shop']){
    for(const path of ['/','/pearls','/pearls/overlays','/generator','/about','/stake','/raffle','/minimart']){
      const res=await response(host,path);
      assert.equal(getRedirectUrl(res),null);
    }
  }
});
test('original builder host and existing /build-a-pearl rewrite remain unchanged',async()=>{
  const res=await response('build-a-pearl.tacotribe.shop','/');
  assert.equal(getRedirectUrl(res),null);
  assert.equal(getRewrittenUrl(res),'https://build-a-pearl.tacotribe.shop/build-a-pearl.html');
  const canonical=await response('oysterbar.tacotribe.shop','/build-a-pearl');
  assert.equal(getRedirectUrl(canonical),null);
  assert.equal(getRewrittenUrl(canonical),'https://oysterbar.tacotribe.shop/build-a-pearl.html');
});
