import sharp from 'sharp'
import { imageType, resolveArt, validToken } from './discordArtResolver.mjs'

export const DISCORD_ART_MAX_BYTES=16*1024*1024
export const DISCORD_ART_MAX_PIXELS=16_000_000
export const DISCORD_ART_SIZE=512
export const DISCORD_PNG_MAX_BYTES=2*1024*1024
const rasterTypes=new Set(['image/png','image/jpeg','image/gif','image/webp','image/avif'])

// Preserve the exact source identity. Decode one raster frame, strip metadata,
// fit inside a bounded square without cropping or upscaling, and encode real PNG.
// Do not pass untrusted SVG/XML to a native parser, even if labelled as a raster.
export async function discordPNG(bytes) {
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>DISCORD_ART_MAX_BYTES||!rasterTypes.has(imageType(bytes)))
    throw Error('Unsupported or oversized raster artwork')
  const pipeline=sharp(bytes,{failOn:'warning',limitInputPixels:DISCORD_ART_MAX_PIXELS,animated:false,pages:1,sequentialRead:true})
  const meta=await pipeline.metadata()
  if(!meta.width||!meta.height||meta.width*meta.height>DISCORD_ART_MAX_PIXELS)
    throw Error('Artwork dimensions exceed limits')
  const png=await pipeline.timeout({seconds:3}).rotate().resize({
    width:DISCORD_ART_SIZE,height:DISCORD_ART_SIZE,fit:'inside',withoutEnlargement:true
  }).png({compressionLevel:6}).toBuffer()
  if(png.length>DISCORD_PNG_MAX_BYTES||imageType(png)!=='image/png')throw Error('Invalid normalized artwork')
  return png
}
// Most notifications follow a DApp page view where the existing exact browser
// artwork is already CDN-cached. Reuse that fixed URL on a brief budget before
// falling back to the same SSRF-hardened metadata resolver on a cache miss.
export async function discordArtSource(address,id,{fetcher=fetch,resolver=resolveArt}={}) {
  if(!validToken(address,id))throw Error('Invalid NFT')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),1500)
  let reader
  try{
    const url='https://oysterbar.tacotribe.shop/api/nft-art/'+address.toLowerCase()+'/'+id
    const response=await fetcher(url,{method:'GET',redirect:'error',signal:controller.signal})
    if(!response.ok||!response.body||Number(response.headers.get('content-length'))>DISCORD_ART_MAX_BYTES)
      throw Error('Original artwork unavailable')
    reader=response.body.getReader()
    const chunks=[]
    let size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.length
      if(size>DISCORD_ART_MAX_BYTES)throw Error('Original artwork oversized')
      chunks.push(Buffer.from(value))
    }
    const bytes=Buffer.concat(chunks),type=imageType(bytes)
    if(!rasterTypes.has(type))throw Error('Original raster unavailable')
    return {bytes,type}
  }catch{
    // Even if the original URL is not currently cached, keep the real token
    // identity and use the established chain/marketplace resolution paths.
  }finally{
    clearTimeout(timeout)
    controller.abort()
    if(reader)void reader.cancel().catch(()=>{})
  }
  return resolver(address,id)
}
export async function resolveDiscordPNG(address,id,resolver=discordArtSource) {
  if(!validToken(address,id))throw Error('Invalid NFT')
  const {bytes}=await resolver(address,id)
  return discordPNG(bytes)
}
