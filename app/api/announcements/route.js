import { prepareDiscordMedia } from "../../../utils/discordMedia.mjs"
import { get, put, BlobPreconditionFailedError } from "@vercel/blob"
import { ORIGIN, isHash, verifyAnnouncement, dispatchListing, sendDiscord, makeHintGuard } from "../../../utils/discordAnnouncements.mjs"

export const dynamic="force-dynamic"
export const runtime="nodejs"
export const maxDuration=30
const reply=(status,code=200)=>Response.json({status},{status:code,headers:{"Cache-Control":"private, no-store"}})
const guard=makeHintGuard()
const store={
  async read(path){
    const blob=await get(path,{access:"private",useCache:false})
    if (!blob) return null
    return {value:await new Response(blob.stream).json(),version:blob.blob.etag}
  },
  async write(path,value,version){
    try{
      await put(path,JSON.stringify(value),{access:"private",contentType:"application/json",addRandomSuffix:false,
        allowOverwrite:!!version,ifMatch:version||undefined,cacheControlMaxAge:60})
      return true
    }catch(error){
      if (error instanceof BlobPreconditionFailedError||/already exists/i.test(error.message)) return false
      throw error
    }
  }
}

async function rpc(method,params){
  const response=await fetch(process.env.PEARLS_ANNOUNCEMENT_RPC,{method:"POST",cache:"no-store",redirect:"error",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),
    signal:AbortSignal.timeout(4000)})
  if (!response.ok) throw Error("RPC unavailable")
  const result=await response.json()
  if (result.error||!("result" in result)) throw Error("RPC unavailable")
  return result.result
}

export async function POST(request){
  const started=Date.now()
  const storeWebhook=process.env.DISCORD_PEARLS_STORE_WEBHOOK
  const claimsWebhook=process.env.DISCORD_PEARLS_CLAIMS_WEBHOOK
  const cutoff=value=>/^[1-9][0-9]{0,14}$/.test(value||"")?Number(value):0
  const claimsActivation=claimsWebhook?cutoff(process.env.PEARLS_CLAIMS_START_BLOCK):0
  const ticketActivation=storeWebhook?cutoff(process.env.PEARLS_TICKETS_START_BLOCK):0
  const raffleActivation=storeWebhook?cutoff(process.env.PEARLS_RAFFLE_START_BLOCK):0
  const stakeActivation=claimsWebhook?cutoff(process.env.PEARLS_STAKE_START_BLOCK):0
  if (!process.env.PEARLS_ANNOUNCEMENT_RPC || (!claimsActivation&&!ticketActivation&&!raffleActivation&&!stakeActivation)) return reply("disabled")
  // Same-origin browser defense, not authentication: any submitted hash is independently
  // verified on chain. Limit volume with production WAF; no client authority or secret.
  if (request.headers.get("origin")!==ORIGIN || (request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site")!=="same-origin")) return reply("ignored",403)
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply("ignored",415)
  let hash
  try{
    if (Number(request.headers.get("content-length"))>256) return reply("ignored",413)
    const reader=request.body.getReader()
    let chunks=[],size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.length
      if(size>256){await reader.cancel();return reply("ignored",413)}
      chunks.push(value)
    }
    const body=JSON.parse(Buffer.concat(chunks).toString("utf8"))
    if (Object.keys(body).length!==1||!isHash(body.hash)) return reply("ignored",400)
    hash=body.hash
  }catch{return reply("ignored",400)}
  try{
    const status=await guard(hash,async()=>{
      const result=await verifyAnnouncement(hash,rpc,claimsActivation,ticketActivation,32,raffleActivation,stakeActivation)
      if (result.status!=="verified") return result.status
      const webhook=["claim","stake"].includes(result.listing.kind)?claimsWebhook:storeWebhook
      const dispatch=await dispatchListing(result.listing,store,async payload=>{
        // Keep at least ten seconds of the function budget free for posting
        // and recording the result. Never turn a slow image into a failed alert.
        const media=await prepareDiscordMedia(payload,result.listing,Math.min(12000,Math.max(0,20000-(Date.now()-started))))
        return sendDiscord(webhook,media.payload,fetch,media.attachment)
      })
      return dispatch.status
    })
    return reply(status,status==="pending"?202:200)
  }catch{return reply("pending",503)}
}
