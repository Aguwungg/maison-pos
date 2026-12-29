'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const output=path.join(root,'dist');
fs.rmSync(output,{force:true,recursive:true});
fs.mkdirSync(output);
for(const name of ['index.html','style.css','app.js','maison-logo.jpg','manifest.webmanifest','sw.js']) {
  fs.copyFileSync(path.join(root,'web',name),path.join(output,name));
}
