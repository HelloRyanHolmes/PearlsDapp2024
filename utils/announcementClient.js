// Browser hints carry ONLY the confirmed transaction hash. The route owns all verification.
const KEY="pearls-announcements-v1"
let active=false
const read=()=>{
  try{
    const values=JSON.parse(localStorage.getItem(KEY)||"[]")
    return Array.isArray(values)?values.filter(v=>/^0x[a-f0-9]{64}$/i.test(v.hash)&&Date.now()-v.at<86400000).slice(-512):[]
  }catch{return []}
}
function save(items){try{localStorage.setItem(KEY,JSON.stringify(items))}catch{}}
async function hint(hash){
  try{
    const response=await fetch("/api/announcements",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({hash}),keepalive:true,signal:AbortSignal.timeout(25000)})
    const {status}=await response.json()
    if (response.ok&&["sent","ignored","failed","quarantined","disabled"].includes(status)) {
      save(read().filter(v=>v.hash!==hash))
    }
  }catch{}
}
export function queueAnnouncement(hash){
  if(!/^0x[a-f0-9]{64}$/i.test(hash||""))return
  save([...read().filter(v=>v.hash!==hash),{hash,at:Date.now()}].slice(-512))
  // Initiate before reload, then the page's mounted retry loop carries it across refresh.
  void hint(hash)
}
export function retryAnnouncements(){
  if(active)return ()=>{}
  active=true
  let stopped=false,timer
  async function tick(){
    for(const {hash} of read().slice(0,4)){
      if(stopped)return
      await hint(hash)
    }
    if(!stopped)timer=setTimeout(tick,15000)
  }
  void tick()
  return ()=>{stopped=true;clearTimeout(timer);active=false}
}
