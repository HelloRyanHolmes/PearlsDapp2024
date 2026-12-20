import { resolveArt, validToken } from '../../../../../utils/resolveArt.mjs'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request, { params }) {
  const { address, tokenId } = await params
  if (!validToken(address, tokenId)) return new Response(null, { status: 400 })
  try {
    const { bytes, type } = await resolveArt(address, tokenId)
    return new Response(new Blob([bytes]).stream(), { headers: {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    } })
  } catch {
    return new Response(null, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
