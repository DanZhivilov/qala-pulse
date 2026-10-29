import fs from 'node:fs';import path from 'node:path';
const backup=path.join(process.cwd(),'.sites-runtime','authored-dist');
if(!fs.existsSync(backup))throw Error('Missing authored UI backup');
fs.mkdirSync('dist',{recursive:true});
for(const name of fs.readdirSync(backup))fs.copyFileSync(path.join(backup,name),path.join('dist',name));
console.log('Authored UI restored alongside generated cloud output');
