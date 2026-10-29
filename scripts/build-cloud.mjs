import {spawnSync} from 'node:child_process';
await import('./prepare-cloud.mjs');
let result;
try{result=spawnSync(process.execPath,['scripts/run-framework.mjs','build'],{stdio:'inherit'});}
finally{await import('./restore-ui.mjs');}
if(result?.error)throw result.error;
process.exit(result?.status??1);
