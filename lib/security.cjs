'use strict';
const {pbkdf2Sync,randomBytes,timingSafeEqual}=require('node:crypto');
function equal(a,b){
  if(typeof a!=='string'||typeof b!=='string')return false;
  const left=Buffer.from(a),right=Buffer.from(b);
  return left.length===right.length&&timingSafeEqual(left,right);
}
module.exports={
  random:()=>randomBytes(16).toString('hex'),
  hash:(password,salt)=>pbkdf2Sync(password,salt,210000,32,'sha256').toString('hex'),
  equal,
};
