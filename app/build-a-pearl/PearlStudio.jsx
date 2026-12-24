'use client';
import {useEffect,useRef,useState} from 'react';
import {initial,categories,choices,variants,normalize,change,randomize,filesFor} from './builderLogic.mjs';
import {SIZE,overlaysFor,compatibleOverlay,nftImagePath,fitImage} from '../pearls/overlays/overlayLogic.mjs';
import styles from './studio.module.css';

const layerPath=file=>'/pearl-studio/'+file;
const overlayPath=name=>'/pearls-info/overlays/'+name+'.png';
const MAX_BYTES=20*1024*1024;
const imageTypes=['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/avif'];
function imageFromURL(src){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error('The image could not be opened.'));
    image.src=src;
  });
}
async function decodeBlob(blob){
  if(blob.size>MAX_BYTES)throw new Error('Choose an image smaller than 20 MB.');
  if(!imageTypes.includes(blob.type.split(';')[0]))throw new Error('Choose a supported image.');
  const url=URL.createObjectURL(blob);
  try{
    const image=await imageFromURL(url);
    if(image.naturalWidth*image.naturalHeight>40000000)throw new Error('Image dimensions are too large.');
    return image;
  }finally{URL.revokeObjectURL(url);}
}

export default function PearlStudio(){
  const [mode,setMode]=useState('build'),[dark,setDark]=useState(false),[layers,setLayers]=useState(null),[selected,setSelected]=useState(initial),[overlay,setOverlay]=useState('');
  const [category,setCategory]=useState('Background');
  const activeOverlay=compatibleOverlay(overlay,mode,selected.Body);
  const visibleOverlays=overlaysFor(mode,selected.Body);
  const [nftId,setNftId]=useState(''),[nftImage,setNftImage]=useState(null),[uploadImage,setUploadImage]=useState(null);
  const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[status,setStatus]=useState('Loading artwork.'),[loadError,setLoadError]=useState(false),[drawError,setDrawError]=useState(false),[retry,setRetry]=useState(0),[renderRetry,setRenderRetry]=useState(0);
  const canvasRef=useRef(null),cache=useRef(new Map()),loadRequest=useRef(0),drawRequest=useRef(0),active=useRef(null),png=useRef(null);

  useEffect(()=>{
    const controller=new AbortController();
    setLoadError(false);
    fetch('/pearl-studio/layers.json',{signal:controller.signal})
      .then(response=>{if(!response.ok)throw new Error('Missing collection.');return response.json();})
      .then(data=>{setLayers(data);setSelected(prev=>normalize(data,prev));})
      .catch(error=>{if(error.name!=='AbortError'){setLoadError(true);setStatus('Could not load the collection.');}});
    return ()=>controller.abort();
  },[retry]);

  useEffect(()=>()=>{active.current?.abort();loadRequest.current++;drawRequest.current++;if(png.current)URL.revokeObjectURL(png.current);},[]);

  useEffect(()=>{if(overlay!==activeOverlay)setOverlay(activeOverlay);},[overlay,activeOverlay]);

  function chooseMode(next){
    if(next===mode)return;
    active.current?.abort();loadRequest.current++;setBusy(false);setReady(false);setMode(next);
    setStatus(next==='build'?'Loading artwork.':next==='nft'?'Enter a Pearl NFT number.':'Upload artwork to begin.');
  }
  function selectTrait(key,value){setReady(false);setSelected(prev=>change(layers,prev,key,value));}
  function selectOverlay(value){if(value===overlay)return;setReady(false);setOverlay(value);}
  async function loadBase(kind,source){
    const current=++loadRequest.current;
    active.current?.abort();
    const controller=new AbortController();active.current=controller;
    setBusy(true);setReady(false);setStatus('Loading artwork...');
    if(kind==='nft')setNftImage(null);else setUploadImage(null);
    try{
      const blob=await source(controller.signal),image=await decodeBlob(blob);
      if(current!==loadRequest.current)return;
      if(kind==='nft')setNftImage(image);else setUploadImage(image);
    }catch(error){if(current===loadRequest.current)setStatus(error.name==='AbortError'?'Load cancelled.':error.message||'Artwork could not be loaded.');}
    finally{if(current===loadRequest.current)setBusy(false);}
  }
  function loadNFT(event){
    event.preventDefault();
    try{const url=nftImagePath(nftId);loadBase('nft',async signal=>{
      const response=await fetch(url,{signal});
      if(!response.ok)throw new Error('Could not retrieve that Pearl. Check its NFT number or upload your image.');
      return response.blob();
    });}catch(error){setStatus(error.message);}
  }
  function loadUpload(event){
    const file=event.target.files?.[0];if(!file)return;
    loadBase('upload',async()=>file);event.target.value='';
  }

  useEffect(()=>{
    const serial=++drawRequest.current,canvas=canvasRef.current;
    if(!canvas)return;
    const context=canvas.getContext('2d');
    setReady(false);setDrawError(false);
    if(png.current){URL.revokeObjectURL(png.current);png.current=null;}
    const base=mode==='nft'?nftImage:uploadImage;
    if((mode==='build'&&!layers)||(mode!=='build'&&!base)){context.clearRect(0,0,SIZE,SIZE);return;}
    setStatus('Loading artwork.');
    const layerFiles=mode==='build'?filesFor(layers,selected):[];
    for(const file of cache.current.keys())if(!layerFiles.includes(file))cache.current.delete(file);
    function loadLayer(file){
      if(!cache.current.has(file)){
        const promise=imageFromURL(layerPath(file)).catch(error=>{cache.current.delete(file);throw error;});
        cache.current.set(file,promise);
      }
      return cache.current.get(file);
    }
    (async()=>{
      try{
        const art=await Promise.all(layerFiles.map(loadLayer));
        const overlayImage=activeOverlay?await imageFromURL(overlayPath(activeOverlay)):null;
        if(serial!==drawRequest.current)return;
        context.clearRect(0,0,SIZE,SIZE);
        if(mode==='build'){for(const image of art)context.drawImage(image,0,0);}
        else context.drawImage(base,...fitImage(base.naturalWidth,base.naturalHeight));
        if(overlayImage)context.drawImage(overlayImage,0,0,SIZE,SIZE);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(serial!==drawRequest.current)return;
        if(!blob)throw new Error('PNG unavailable.');
        png.current=URL.createObjectURL(blob);setReady(true);setStatus('2008 × 2008 PNG');
      }catch(error){if(serial===drawRequest.current){setDrawError(true);setStatus(error.message||'Artwork could not be loaded.');}}
    })();
    return ()=>{drawRequest.current++;};
  },[mode,layers,selected,nftImage,uploadImage,activeOverlay,retry,renderRetry]);

  function download(){
    if(!ready||!png.current)return;
    const a=document.createElement('a');a.href=png.current;a.download='my-pearl'+(activeOverlay?'-'+activeOverlay:'')+'.png';
    document.body.appendChild(a);a.click();a.remove();
  }

  return <main className={styles.page+(dark?' '+styles.dark:'')}>
    <header className={styles.title}><div><h1>Build a Pearl</h1><p>Build, load or upload your artwork and add an original Pearls overlay.</p></div><button type="button" onClick={()=>setDark(value=>!value)}>{dark?'Light mode':'Dark mode'}</button></header>
    <div className={styles.modes} role="group" aria-label="Artwork source">
      {[['build','Build a Pearl'],['nft','NFT number'],['upload','Upload artwork']].map(([value,label])=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>chooseMode(value)}>{label}</button>)}
    </div>
    <div className={styles.workspace}>
      <section className={styles.preview} aria-label="Artwork preview">
        <canvas width={SIZE} height={SIZE} ref={canvasRef} aria-label="Your Pearl preview"/>
        <div className={styles.actions}>
          {mode==='build'&&<><button type="button" disabled={!layers} onClick={()=>{setReady(false);setSelected(randomize(layers));}}>Randomize</button>
          <button type="button" disabled={!layers} onClick={()=>{setReady(false);setSelected({...initial});}}>Reset</button></>}
          <button type="button" className={styles.primary} disabled={!ready||busy} onClick={download}>Download PNG</button>
        </div>
        <p role="status" aria-live="polite">{status} {loadError&&mode==='build'&&<button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button>} {drawError&&<button type="button" onClick={()=>setRenderRetry(n=>n+1)}>Retry preview</button>}</p>
      </section>
      <section className={styles.controls} aria-label="Artwork source settings">
        {mode==='build'&&<><h2>Choose features</h2>{layers?<><div className={styles.categories} role="group" aria-label="Trait categories">
          {categories.map(key=><button key={key} type="button" aria-pressed={category===key} onClick={()=>setCategory(key)}><strong>{key}</strong><small>{selected[key]}</small></button>)}
        </div><h3>{category}</h3><div aria-label={category+' choices'} className={styles.traits}>
          {choices(layers,selected,category).map(name=>{const file=variants(layers,selected,category)[name];return <button type="button" key={name} aria-pressed={selected[category]===name} onClick={()=>selectTrait(category,name)}>
            {file?<img src={'/pearl-studio/thumbs/'+file} alt="" loading="lazy"/>:<span className={styles.none} aria-hidden="true">×</span>}<span>{name}</span>
          </button>})}
        </div></>:<p>Loading collection...</p>}</>}
        {mode==='nft'&&<form className={styles.lookup} onSubmit={loadNFT}><h2>Use an existing Pearl</h2><label htmlFor="pearl-id">NFT number</label><div><input id="pearl-id" value={nftId} onChange={event=>setNftId(event.target.value)} inputMode="numeric" placeholder="e.g. 100" required/><button type="submit" disabled={busy}>Load Pearl</button></div></form>}
        {mode==='upload'&&<div className={styles.lookup}><h2>Upload your own artwork</h2><label>Choose an image<input type="file" aria-label="Upload artwork" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" onChange={loadUpload}/></label><p>PNG, JPEG, WebP, GIF or AVIF up to 20 MB.</p></div>}
      </section>
    </div>
    <section id="overlays" className={styles.overlays}>
      <h2>Choose an overlay</h2>
      <div className={styles.tiles+(mode==='build'?' '+styles.matchingTiles:'')}><button type="button" aria-pressed={!activeOverlay} onClick={()=>selectOverlay('')}>No overlay</button>
        {visibleOverlays.map(name=><button key={name} type="button" aria-pressed={activeOverlay===name} onClick={()=>selectOverlay(name)}><img src={overlayPath(name)} alt=""/><span>{name.replace('-',' · ')}</span></button>)}
      </div>
    </section>
    <footer className={styles.footer}><a href="/pearls">About Pearls</a><a href="/">Oyster Bar</a></footer>
  </main>
}
