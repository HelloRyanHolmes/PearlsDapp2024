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
