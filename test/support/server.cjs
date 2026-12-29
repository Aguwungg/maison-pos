'use strict';
const {spawn}=require('node:child_process');
const path=require('node:path');
const {createInterface}=require('node:readline');
const {once}=require('node:events');

async function serve(database){
  const child=spawn(process.execPath,[path.join(__dirname,'..','..','server.cjs'),'--demo'],{
    env:{...process.env,MAISON_HOST:'127.0.0.1',MAISON_PORT:'0',MAISON_DATA:database,MAISON_PORTAL:'',MAISON_SYNC_KEY:''},
    stdio:['ignore','pipe','pipe'],
  });
  let errors='';child.stderr.on('data',chunk=>{errors+=chunk;});
  const lines=createInterface({input:child.stdout});
  const address=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill();reject(new Error(`Server uji tidak siap. ${errors}`));},10000);
    lines.on('line',line=>{const url=line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url){clearTimeout(timer);resolve(url);}});
    child.once('error',error=>{clearTimeout(timer);reject(error);});
    child.once('exit',code=>{clearTimeout(timer);reject(new Error(`Server uji keluar (${code}). ${errors}`));});
  });
  async function stop(){
    if(child.exitCode!==null||child.signalCode!==null)return;
    const exited=once(child,'exit');child.kill();await exited;
  }
  return {address,stop};
}

module.exports={serve};
