import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { prepareDiscordMedia } from '../utils/discordMedia.mjs'
import { announcement, sendDiscord, verifyAnnouncement, PEARL_NFT, ORIGIN } from '../utils/discordAnnouncements.mjs'
import fs from 'node:fs'

const collection=PEARL_NFT.toLowerCase()
const exact=await sharp({create:{width:16,height:16,channels:4,background:'#ff2222'}}).png().toBuffer()
const listing={kind:'claim',count:1,id:'1582',collection,name:'Pearls',recipient:'0x'+'11'.repeat(20),amount:'1000000000000000000',hash:'0x'+'11'.repeat(32)}
const pngResponse=()=>new Response(exact,{headers:{'Content-Type':'image/png'}})

test('single claim attaches actual PNG, same transport preserves fields and links',async()=>{
  let requests=[]
  const original=announcement(listing)
  const media=await prepareDiscordMedia(original,listing,1000,{fetcher:async(url,opt)=>{
    requests.push(url);assert.equal(opt.redirect,'error');return pngResponse()
  },fallback:()=>assert.fail()})
  assert.deepEqual(requests,[ORIGIN+'/api/discord-art/'+collection+'/1582'])
  assert.deepEqual(media.attachment.bytes,exact)
  assert.equal(media.payload.embeds[0].thumbnail.url,'attachment://nft-art.png')
  assert.deepEqual(media.payload.embeds[0].fields,original.embeds[0].fields)
  assert.equal(media.payload.embeds[0].description,original.embeds[0].description)
  assert.equal(original.embeds[0].thumbnail.url,requests[0])
  let posts=0
  const outcome=await sendDiscord('https://discord.com/api/webhooks/123456789012345678/mock',media.payload,async(url,opt)=>{
    posts++
    assert.equal(url.searchParams.get('wait'),'true')
    assert.equal(opt.redirect,'error')
    assert.ok(opt.body instanceof FormData)
    const p=JSON.parse(opt.body.get('payload_json'))
    assert.deepEqual(p.allowed_mentions,{parse:[]})
    assert.equal(p.embeds[0].thumbnail.url,'attachment://nft-art.png')
    const file=opt.body.get('files[0]')
    assert.equal(file.name,'nft-art.png');assert.equal(file.type,'image/png')
    assert.deepEqual(Buffer.from(await file.arrayBuffer()),exact)
    return {ok:true,status:200,json:async()=>({id:'123456789012345678'})}
  },media.attachment)
  assert.deepEqual(outcome,{status:'sent',messageId:'123456789012345678'})
  assert.equal(posts,1)
})
test('aggregate artwork races only three independently verified included token IDs',async()=>{
  const aggregate={...listing,id:undefined,count:5,representativeId:'1',artIds:['1','2','3','4','5']}
  let requested=[]
  const media=await prepareDiscordMedia(announcement(aggregate),aggregate,500,{fetcher:async(url)=>{
    requested.push(url.split('/').at(-1))
    if(url.endsWith('/2'))return pngResponse()
    return new Response(null,{status:502})
  },fallback:()=>assert.fail()})
  assert.deepEqual(requested,['1','2','3'])
  assert.deepEqual(media.attachment.bytes,exact)
  assert.equal(media.payload.embeds[0].thumbnail.url,'attachment://nft-art.png')
})
test('single and prize alerts never use other token IDs, fallback is labeled and retains original text',async()=>{
  const p={...listing,artIds:['2','3']}
  let requested=[]
  const media=await prepareDiscordMedia(announcement(p),p,500,{fetcher:async(url)=>{requested.push(url);return new Response(null,{status:502})}})
  assert.equal(requested.length,1);assert.ok(requested[0].endsWith('/1582'))
  assert.equal(media.payload.embeds[0].thumbnail.url,'attachment://oyster-bar-art.png')
  assert.match(media.payload.embeds[0].footer.text,/Pearls collection artwork \(NFT image unavailable\)/)
  assert.equal((await sharp(media.attachment.bytes).metadata()).format,'png')
  const external={kind:'tickets',id:'5',count:'2',collection:'0x'+'aa'.repeat(20),name:'Other Collection',cost:'1000000000000000000',recipient:listing.recipient,hash:listing.hash}
  const prize=await prepareDiscordMedia(announcement(external),external,0,{fetcher:()=>assert.fail()})
  assert.match(prize.payload.embeds[0].footer.text,/Oyster Bar artwork \(prize image unavailable\)/)
  assert.equal(prize.payload.embeds[0].description,announcement(external).embeds[0].description)
})
test('cold/invalid art or exhausted budget still yields one verified text embed if local fallback fails',async()=>{
  const original=announcement(listing)
  const media=await prepareDiscordMedia(original,listing,10,{fetcher:()=>new Promise(()=>{}),fallback:()=>{throw Error('unavailable')}})
  assert.equal(media.attachment,undefined)
  assert.equal(media.payload.embeds[0].thumbnail,undefined)
  assert.match(media.payload.embeds[0].footer.text,/NFT image unavailable/)
  assert.deepEqual(media.payload.embeds[0].fields,original.embeds[0].fields)
  let posts=0
  await assert.rejects(sendDiscord('https://discord.com/api/webhooks/123456789012345678/mock',media.payload,async()=>{posts++;throw Error('ambiguous network response')}))
  assert.equal(posts,1)
})
test('untrusted art URL, oversized PNG and wrong content type cannot attach arbitrary bytes',async()=>{
  const tampered=announcement(listing)
  tampered.embeds[0].thumbnail.url='https://evil.example/path'
  const rejected=await prepareDiscordMedia(tampered,listing,500,{fetcher:()=>assert.fail(),fallback:async()=>exact})
  assert.equal(rejected.attachment.filename,'oyster-bar-art.png')
  for(const response of [
    new Response(exact,{headers:{'Content-Type':'text/html'}}),
    new Response(exact,{headers:{'Content-Type':'image/png','Content-Length':'3000000'}}),
    new Response(Buffer.from('not png'),{headers:{'Content-Type':'image/png'}})
  ]) {
    const media=await prepareDiscordMedia(announcement(listing),listing,500,{fetcher:async()=>response,fallback:async()=>exact})
    assert.equal(media.attachment.filename,'oyster-bar-art.png')
  }
})
test('archived aggregate verification supplies at most three original candidate IDs',async()=>{
  const f=JSON.parse(fs.readFileSync(new URL('./fixtures/pearls-claim-large.json',import.meta.url),'utf8'))
  const r=await verifyAnnouncement(f.hash,async(method,params)=>f.data[JSON.stringify([method,params])],f.block-1,0,32,0,0)
  assert.equal(r.status,'verified')
  assert.equal(r.listing.artIds.length,3)
  assert.equal(r.listing.artIds[0],r.listing.representativeId)
})

