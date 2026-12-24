export const SIZE = 2008;
export const PEARLS = '0x76840d45545c525be93576864288a7e2800144c7';
export const OVERLAYS = ['GM','GN','LFG'].flatMap(kind => ['black','tan','white'].map(color => kind+'-'+color));
export function nftImagePath(id) {
  const value = String(id).trim();
  if(!/^(0|[1-9]\d{0,77})$/.test(value) || BigInt(value)>=2n**256n) throw new Error('Enter a valid NFT number.');
  return '/api/nft-art/'+PEARLS+'/'+value;
}
export function fitImage(width,height) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('Invalid image dimensions.');
  const scale=Math.min(SIZE/width,SIZE/height);
  const w=width*scale,h=height*scale;
  return [(SIZE-w)/2,(SIZE-h)/2,w,h];
}
