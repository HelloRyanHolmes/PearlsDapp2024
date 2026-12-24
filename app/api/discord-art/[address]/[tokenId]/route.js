import { resolveDiscordPNG } from '../../../../../utils/discordArt.mjs'
import { validToken } from '../../../../../utils/resolveArt.mjs'

export const dynamic='force-dynamic'
export const runtime='nodejs'
export const maxDuration=30

export async function GET(request,{params}) {
  const {address,tokenId}=await params
  if(!validToken(address,tokenId))return new Response(null,{status:400,headers:{'Cache-Control':'no-store'}})
  try {
    const bytes=await resolveDiscordPNG(address,tokenId)
    return new Response(new Uint8Array(bytes),{headers:{
      'Content-Type':'image/png',
      'Content-Length':String(bytes.length),
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"sandbox; default-src 'none'",
      'Cache-Control':'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
    }})
  } catch {
    // No wrong NFT/bogus placeholder. The announcement still carries exact text
    // and the direct transaction link; a later art request may recover.
    return new Response(null,{status:502,headers:{'Cache-Control':'no-store'}})
  }
}
