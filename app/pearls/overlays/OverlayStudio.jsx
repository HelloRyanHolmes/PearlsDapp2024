'use client';
import {useEffect,useRef,useState} from 'react';
import {SIZE,OVERLAYS,nftImagePath,fitImage} from './overlayLogic.mjs';
import styles from './studio.module.css';

const overlayPath = name => '/pearls-info/overlays/'+name+'.png';
const MAX_BYTES=20*1024*1024;
function decode(blob){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(blob), image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image)};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('The image could not be opened.'))};
    image.src=url;
  });
}
function loadOverlay(name){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error('The overlay could not be loaded.'));
    image.src=overlayPath(name);
  });
}

export default function OverlayStudio(){
  const [id,setId]=useState(''),[base,setBase]=useState(null),[selected,setSelected]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const canvasRef=useRef(null),request=useRef(0),active=useRef(null),drawRequest=useRef(0);
  useEffect(()=>()=>{active.current?.abort();request.current++;drawRequest.current++},[]);

  async function replaceBase(source){
    const n=++request.current;
    active.current?.abort();
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);setReady(false);setBase(null);setStatus('Loading artwork...');
    try{
      const blob=await source(controller.signal);
      if(blob.size>MAX_BYTES)throw new Error('Choose an image smaller than 20 MB.');
      if(!['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/avif'].includes(blob.type.split(';')[0]))throw new Error('Choose a supported image.');
      const image=await decode(blob);
      if(image.naturalWidth*image.naturalHeight>40000000)throw new Error('Image dimensions are too large.');
      if(n!==request.current)return;
      setBase(image);setStatus('Artwork loaded.');
    }catch(error){if(n===request.current)setStatus(error.name==='AbortError'?'Load cancelled.':error.message || 'Could not load this artwork.');}
    finally{if(n===request.current)setBusy(false);}
  }
  function upload(event){
    const file=event.target.files?.[0];
    if(!file)return;
    replaceBase(async()=>file);
    event.target.value='';
  }
  function nft(event){
    event.preventDefault();
    replaceBase(async signal=>{
      const response=await fetch(nftImagePath(id),{signal});
      if(!response.ok)throw new Error('Could not retrieve that Pearl. Check its NFT number or try an upload.');
      return response.blob();
    });
  }
  useEffect(()=>{
    const serial=++drawRequest.current;
    const canvas=canvasRef.current;
    if(!canvas)return;
    const context=canvas.getContext('2d');
    context.clearRect(0,0,SIZE,SIZE);
    setReady(false);
    if(!base)return;
    context.drawImage(base,...fitImage(base.naturalWidth,base.naturalHeight));
    if(!selected){setReady(true);return;}
    loadOverlay(selected).then(image=>{
      if(serial!==drawRequest.current)return;
      context.drawImage(image,0,0,SIZE,SIZE);setReady(true);
    }).catch(error=>{if(serial===drawRequest.current)setStatus(error.message)});
    return ()=>{drawRequest.current++};
  },[base,selected]);

  function download(){
    if(!ready||!base)return;
    canvasRef.current.toBlob(blob=>{
      if(!blob){setStatus('PNG export failed.');return;}
      const url=URL.createObjectURL(blob), link=document.createElement('a');
      link.href=url;link.download='pearl'+(selected?'-'+selected:'')+'.png';
      document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    },'image/png');
  }
  return <div className={styles.studio}>
    <div className={styles.controls}>
      <form onSubmit={nft} className={styles.lookup}><label htmlFor="pearl-id">NFT number</label><div><input id="pearl-id" value={id} onChange={event=>setId(event.target.value)} inputMode="numeric" placeholder="e.g. 100" required/><button type="submit" disabled={busy}>Load Pearl</button></div></form>
      <label className={styles.upload}>Upload artwork<input aria-label="Upload artwork" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" onChange={upload}/></label>
      <h2>Choose an overlay</h2>
      <div className={styles.options}>
        <button type="button" aria-pressed={!selected} onClick={()=>setSelected('')}>No overlay</button>
        {OVERLAYS.map(name=><button type="button" key={name} aria-pressed={selected===name} onClick={()=>setSelected(name)}><img src={overlayPath(name)} alt=""/><span>{name.replace('-',' · ')}</span></button>)}
      </div>
    </div>
    <div className={styles.preview}>
      <canvas width={SIZE} height={SIZE} ref={canvasRef} aria-label="Pearl artwork preview"/>
      <button type="button" disabled={!ready||busy} onClick={download}>Download PNG</button>
      <p role="status" aria-live="polite">{status || 'Select an image to begin.'}</p>
    </div>
  </div>
}
