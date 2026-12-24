const ORIGIN='https://oysterbar.tacotribe.shop'
const LIMIT=2*1024*1024

// Warm only the pinned same-site Discord PNG route. Fetch and consume its body
// so CDN caching is real, never forward credentials, follow redirects, or wait
// past the optional budget. Warmup failure is not a notification failure.
export async function warmDiscordArt(payload,budgetMs=1500,fetcher=fetch){
  if(!(budgetMs>0))return false
  const raw=payload?.embeds?.[0]?.thumbnail?.url||payload?.embeds?.[0]?.image?.url
  if(typeof raw!=='string')return false
  let u
  try{u=new URL(raw)}catch{return false}
  if(u.origin!==ORIGIN||u.username||u.password||u.search||u.hash||
    !/^\/api\/discord-art\/0x[a-f0-9]{40}\/(0|[1-9]\d{0,77})$/i.test(u.pathname))return false
  const controller=new AbortController()
  let timer,reader
  try{
    return await Promise.race([
      new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(false)},Math.min(1500,budgetMs))}),
      (async()=>{
        try{
          const response=await fetcher(u.href,{method:'GET',headers:{Accept:'image/png'},redirect:'error',signal:controller.signal,cache:'no-store'})
          if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/png'||
            Number(response.headers.get('content-length'))>LIMIT||!response.body)return false
          reader=response.body.getReader()
          let size=0,signature=new Uint8Array(0)
          while(true){
            const {done,value}=await reader.read()
            if(done)break
            size+=value.length
            if(size>LIMIT){void reader.cancel().catch(()=>{});return false}
            if(signature.length<8){
              const prefix=value.subarray(0,8-signature.length)
              signature=new Uint8Array([...signature,...prefix])
            }
          }
          return size>=8&&Array.from(signature).join(',')==='137,80,78,71,13,10,26,10'
        }catch{return false}
      })()
    ])
  } finally{clearTimeout(timer);controller.abort();if(reader)void reader.cancel().catch(()=>{})}
}

import { readFile } from 'node:fs/promises'
import path from 'node:path'

const PEARL_COLLECTION='0x76840d45545c525be93576864288a7e2800144c7'
const PNG_SIGNATURE='89504e470d0a1a0a'
const validCollection=value=>/^0x[a-f0-9]{40}$/i.test(value || '')
const validId=value=>/^(0|[1-9]\d{0,77})$/.test(value || '') && BigInt(value)<2n**256n

async function fetchPNG(url,signal,fetcher) {
  const response=await fetcher(url,{method:'GET',headers:{Accept:'image/png'},redirect:'error',signal,cache:'no-store'})
  if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/png'||
    Number(response.headers.get('content-length'))>LIMIT||!response.body)throw Error('PNG unavailable')
  const reader=response.body.getReader()
  try {
    const chunks=[]
    let size=0
    while(true) {
      const {value,done}=await reader.read()
      if(done)break
      size+=value.length
      if(size>LIMIT)throw Error('PNG too large')
      chunks.push(Buffer.from(value))
    }
    const bytes=Buffer.concat(chunks)
    if(bytes.length<24||bytes.subarray(0,8).toString('hex')!==PNG_SIGNATURE)throw Error('Invalid PNG')
    return bytes
  } finally { void reader.cancel().catch(()=>{}) }
}

// Original, bundled brand artwork rather than an unrelated NFT. Strip ancillary
// metadata from the owned PNG at release preparation and trace the local file.
const defaultFallback=()=>readFile(path.join(process.cwd(),'assets/images/discord-pearls-fallback.png'))

// The verified listing is generated server-side from canonical receipts. Never
// accept external/browser-supplied image URLs. For an aggregate only, race up
// to three actual included IDs. For a single NFT or raffle prize preserve its
// exact identity; no alternate NFT. Bounded prefetch means Discord receives
// bytes in the same POST rather than trying a cold remote URL independently.
export async function prepareDiscordMedia(payload,listing,budgetMs,{fetcher=fetch,fallback=defaultFallback}={}) {
  const embed=payload?.embeds?.[0]
  const field=embed?.thumbnail?'thumbnail':embed?.image?'image':null
  if(!field)return {payload}
  const collection=String(listing?.collection||'').toLowerCase()
  const primary=String(listing?.id??listing?.representativeId??'')
  const expected=ORIGIN+'/api/discord-art/'+collection+'/'+primary
  const aggregate=['claim','stake'].includes(listing?.kind) && Number(listing.count)>1
  const candidateIds=[...new Set([primary,...(aggregate&&Array.isArray(listing.artIds)?listing.artIds.map(String):[])])].filter(validId).slice(0,3)
  let bytes,filename='nft-art.png',fallbackLabel
  if(embed[field].url===expected&&validCollection(collection)&&candidateIds.length&&budgetMs>0) {
    const controller=new AbortController()
    let timer
    try {
      bytes=await Promise.race([
        new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null)},Math.min(12000,budgetMs))}),
        Promise.any(candidateIds.map(id=>fetchPNG(ORIGIN+'/api/discord-art/'+collection+'/'+id,controller.signal,fetcher))).catch(()=>null),
      ])
    } finally {clearTimeout(timer);controller.abort()}
  }
  if(!bytes) {
    fallbackLabel=collection===PEARL_COLLECTION
      ? 'Pearls collection artwork (NFT image unavailable)'
      : 'Oyster Bar artwork (prize image unavailable)'
    filename='oyster-bar-art.png'
    try {
      const candidate=await fallback()
      if(Buffer.isBuffer(candidate)&&candidate.length>=24&&candidate.length<=LIMIT&&candidate.subarray(0,8).toString('hex')===PNG_SIGNATURE)bytes=candidate
    } catch {}
  }
  const updated={...embed}
  if(bytes) {
    updated[field]={url:'attachment://'+filename}
    if(fallbackLabel)updated.footer={...updated.footer,text:[updated.footer?.text,fallbackLabel].filter(Boolean).join(' | ')}
    return {payload:{...payload,embeds:[updated,...payload.embeds.slice(1)],attachments:[{id:0,filename,description:fallbackLabel||'Verified NFT artwork'}]},
      attachment:{filename,bytes}}
  }
  // If even the bundled asset cannot be read, preserve the verified text. No
  // external URL or fabricated image, and no second webhook request.
  delete updated[field]
  updated.footer={...updated.footer,text:[updated.footer?.text,'NFT image unavailable'].filter(Boolean).join(' | ')}
  return {payload:{...payload,embeds:[updated,...payload.embeds.slice(1)]}}
}
