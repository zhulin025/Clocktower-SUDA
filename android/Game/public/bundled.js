import {bridge} from './android.js';

// Android serves the assets from the APK under the page's own origin.
export function imageURL(key){
  const value=__CLOCK_IMAGES__[key];
  if(!value)throw Error('缺少内置贴图 '+key);
  return value;
}

export async function model(loader,path){
  try{
    const file=await fetch(path);
    if(!file.ok)throw Error('缺少内置模型 '+path);
    return await loader.parseAsync(await file.arrayBuffer(),'');
  }catch(error){
    bridge.report('modelFailed',path+' '+String(error?.message||''));
    throw error;
  }
}
