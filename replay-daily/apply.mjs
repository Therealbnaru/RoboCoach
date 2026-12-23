import fs from 'node:fs';
import assert from 'node:assert/strict';
import {skuPattern,utc} from './core.mjs';
const file='replay-daily/config.json';
const config=JSON.parse(fs.readFileSync(file));
const {decisions}=JSON.parse(fs.readFileSync(process.argv[2]));
const selected=new Set();
for(const [id,d] of Object.entries(decisions)){
 assert(/^\d+$/.test(id)&&skuPattern.test(d.sku)&&Number.isFinite(utc(d.actual)),'Invalid match identity');
 assert(d.hold===true||(/^[\w-]{11}$/.test(d.id)&&Number.isInteger(d.at)&&Number.isInteger(d.end)&&d.at>=0&&d.end>d.at&&typeof d.evidence==='string'&&d.evidence.trim()),'Invalid clip');
 const entry=d.hold?{sku:d.sku,actual:d.actual,hold:true}:{sku:d.sku,actual:d.actual,id:d.id,at:d.at,end:d.end,evidence:d.evidence};
 const old=config.decisions[id];
 if(old&&Object.entries(entry).every(([k,v])=>old[k]===v))continue;
 assert(!old||process.argv.includes('--replace'),'Existing correction '+id+' protected. Inspect before using --replace.');
 if(old)(config.history??=[]).push({match:id,old});
 config.decisions[id]=entry;
 selected.add(d.sku);
}
if(selected.size){
 const tmp=file+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(config,null,2)+'\n',{flag:'wx'});
 fs.renameSync(tmp,file);
 console.log('Review config.json, then run node replay-daily/run.mjs '+[...selected].join(' '));
}else console.log('No changes');
