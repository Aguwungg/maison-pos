'use strict';
const {createHash}=require('node:crypto');
const directLimit=4_000_000;
async function sendReplica(portal,key,snapshot,fetcher=fetch){
  const address=new URL(portal),body=Buffer.from(JSON.stringify(snapshot),'utf8');
  if(address.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(address.hostname))throw Error('Gunakan HTTPS untuk portal cloud.');
  const url=(pathname)=>new URL(pathname,address);
  const send=async(destination,payload,contentType)=>{
    const response=await fetcher(destination,{method:'POST',redirect:'error',headers:{'Content-Type':contentType,'X-Maison-Sync':key},body:payload,signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error(`Sinkronisasi ${response.status}`);
    return response;
  };
  if(body.length>directLimit){
    const response=await fetcher(url('/api/info'),{redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error(`Konfigurasi portal ${response.status}`);
    const {replicaPartBytes:size}=await response.json();
    if(Number.isInteger(size)&&size>0&&size<=1024*1024){
      const id=createHash('sha256').update(body).digest('hex'),total=Math.ceil(body.length/size);
      if(total>32)throw Error('Snapshot melebihi batas 32 potongan.');
      const upload=(params)=>url(`/api/replica-upload?${new URLSearchParams({id,total,...params})}`);
      for(let part=0;part<total;part++)await send(upload({step:'part',part}),body.subarray(part*size,(part+1)*size),'application/octet-stream');
      return send(upload({step:'commit'}),undefined,'application/octet-stream');
    }
  }
  return send(url('/api/replica'),body,'application/json');
}
module.exports={sendReplica};
