import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const backup=path.join(root,'.sites-runtime','authored-dist');
fs.mkdirSync(backup,{recursive:true});fs.mkdirSync('public',{recursive:true});fs.mkdirSync('cloud',{recursive:true});
for(const name of fs.readdirSync('dist')){
 const src=path.join('dist',name);
 if(fs.statSync(src).isFile() && /\.(html|js|css|json|svg|woff2|ttf|txt)$/.test(name)){
  fs.copyFileSync(src,path.join(backup,name));
  if(name!=='index.html')fs.copyFileSync(src,path.join('public',name));
 }
}
const html=fs.readFileSync('dist/index.html','utf8');
fs.writeFileSync('cloud/document.ts','export const documentHtml = '+JSON.stringify(html)+';\n');
console.log('Prepared authored UI for cloud build');

const residentHtml=fs.readFileSync('dist/resident.html','utf8');
fs.writeFileSync('cloud/resident-document.ts','export const residentHtml = '+JSON.stringify(residentHtml)+';\n');
const landingHtml=fs.readFileSync('dist/landing.html','utf8');
fs.writeFileSync('cloud/landing-document.ts','export const landingHtml = '+JSON.stringify(landingHtml)+';\n');
