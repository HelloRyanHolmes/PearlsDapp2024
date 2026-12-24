import test from "node:test"
import assert from "node:assert/strict"
import sharp from "sharp"
import {discordPNG,discordArtSource,resolveDiscordPNG} from "../utils/discordArt.mjs"
import {warmDiscordArt} from "../utils/discordMedia.mjs"
const a="0x76840d45545c525be93576864288a7e2800144c7"
const u="https://oysterbar.tacotribe.shop/api/discord-art/"+a+"/1582"
test("Pearls Discord art preserves actual pixel aspect and alpha, bounded PNG; rejects SVG and pixel bombs",async()=>{
 const original=await sharp({create:{width:800,height:400,channels:4,background:{r:254,g:41,b:42,alpha:0.7}}}).webp({lossless:true}).toBuffer()
 const png=await resolveDiscordPNG(a,"1582",async(address,id)=>{assert.equal(address,a);assert.equal(id,"1582");return {bytes:original}})
 const meta=await sharp(png).metadata()
 assert.equal(meta.format,"png");assert.equal(meta.width,512);assert.equal(meta.height,256);assert.ok(meta.hasAlpha)
 await assert.rejects(()=>discordPNG(Buffer.from("<svg><image href='file:///x'/></svg>")))
 const huge=await sharp({create:{width:4100,height:4100,channels:3,background:"#fff"}}).png().toBuffer()
 await assert.rejects(()=>discordPNG(huge))
})
test("fixed Oyster domain cached art and warmup; no redirect, failure nonblocking",async()=>{
 const png=await sharp({create:{width:8,height:8,channels:3,background:"#fff"}}).png().toBuffer()
 const r=await discordArtSource(a,"1582",{fetcher:async(url,o)=>{assert.equal(url,"https://oysterbar.tacotribe.shop/api/nft-art/"+a+"/1582");assert.equal(o.redirect,"error");return new Response(png)},resolver:()=>assert.fail()})
 assert.deepEqual(r.bytes,png)
 const p={embeds:[{thumbnail:{url:u}}]}
 assert.equal(await warmDiscordArt(p,500,async(url,o)=>{assert.equal(url,u);assert.equal(o.redirect,"error");return new Response(png,{headers:{"Content-Type":"image/png"}})}),true)
 assert.equal(await warmDiscordArt(p,10,()=>new Promise(()=>{})),false)
 assert.equal(await warmDiscordArt({embeds:[{thumbnail:{url:u.replace("oysterbar","dapps")}}]},500,()=>assert.fail()),false)
 assert.equal(await warmDiscordArt(p,500,async()=>new Response(null,{status:502})),false)
})
