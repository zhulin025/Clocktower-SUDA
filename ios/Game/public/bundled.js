// These images are data URLs so they remain usable in a WebGL canvas even
// under WebKit's opaque file origin. GLBs are read only when they are visible.
export function imageURL(key){
  const value=__CLOCK_IMAGES__[key];
  if(!value)throw Error('缺少内置贴图 '+key);
  return value;
}

export async function model(loader,path){
  try{
    const data=await window.webkit.messageHandlers.clockModel.postMessage(path);
    const binary=atob(data),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return await loader.parseAsync(bytes.buffer,'');
  }catch(error){
    window.webkit.messageHandlers.clock.postMessage({op:'report',phase:'modelFailed',detail:path+' '+String(error?.message||'')});
    throw error;
  }
}
