export const initial = Object.freeze({
  Background:'Land', Body:'Black', Emotion:'Arrogant', Clothes:'Bell',
  Ears:'Groovy', Eyewear:'Beat Up', Hair:'Crazy', Hand:'Sup'
});
export const categories=Object.keys(initial);
export function variants(layers,selected,key){
  if(key==='Hand')return layers['Hand '+selected.Body];
  if(key==='Emotion'&&selected.Body==='Black')return layers['Emotion Dark Skin'];
  return layers[key==='Ears'?'Ear Assets':key];
}
export function choices(layers,selected,key){
  const items=Object.keys(variants(layers,selected,key));
  return ['Body','Emotion'].includes(key)?items:['None',...items];
}
export function normalize(layers,selection){
  const result={...selection};
  for(const key of categories){
    const values=choices(layers,result,key);
    if(!values.includes(result[key]))result[key]=values[0];
  }
  return result;
}
export function change(layers,selected,key,value){
  if(!choices(layers,selected,key).includes(value))throw new Error('Unknown trait');
  return normalize(layers,{...selected,[key]:value});
}
export function step(layers,selected,key,direction){
  const values=choices(layers,selected,key);
  return change(layers,selected,key,values[(values.indexOf(selected[key])+direction+values.length)%values.length]);
}
export function randomize(layers,random=Math.random){
  const next={...initial};
  for(const key of categories){
    const options=choices(layers,next,key);
    next[key]=options[Math.floor(random()*options.length)];
  }
  return normalize(layers,next);
}
export function filesFor(layers,selection){
  const selected=normalize(layers,selection);
  return ['Background','Body','Emotion','Clothes','Eyewear','Hair','Ears','Hand'].map(key=>variants(layers,selected,key)[selected[key]]).filter(Boolean);
}
