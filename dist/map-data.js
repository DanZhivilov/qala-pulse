'use strict';
/* Map preparation only: no geocoding, network access, or mutations of source records. */
(() => {
 const center=Object.freeze([52.2873,76.9674]);
 const bounds=Object.freeze([Object.freeze([52.18,76.80]),Object.freeze([52.40,77.12])]);
 const done=new Set(['resolved','closed']);
 // All positions must be supplied and verified on the record itself. A familiar
 // seed ID, address, district, or cluster ID is never a coordinate fallback.
 const privateItem=item=>Boolean(item.is_private)||String(item.source_type||'').toLowerCase()==='direct';
 function verifiedPosition(item){
  if(item.location_verified!==true)return null;
  const canonical='latitude' in item||'longitude' in item;
  const lat=canonical?item.latitude:item.lat,lng=canonical?item.longitude:item.lng;
  if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
  if(lat<bounds[0][0]||lat>bounds[1][0]||lng<bounds[0][1]||lng>bounds[1][1])return null;
  return {lat,lng};
 }
 function position(item,options){
  const example=item.synthetic===true;
  if(example&&!(options.allowDemo===true&&options.synthetic===true))return null;
  const verified=verifiedPosition(item);
  return verified?{...verified,example}:null;
 }
 function status(items){
  if(items.length&&items.every(item=>done.has(item.status)))return 'resolved';
  if(items.some(item=>item.status==='assigned'||item.status==='in_progress'))return 'working';
  return 'review';
 }
 function build(clusters,options={}){
  options=options||{};
  const points=[],unlocated=[],mappedClusters=new Set();
  let unlocatedItemCount=0,privateItemCount=0;
  for(const cluster of Array.isArray(clusters)?clusters:[]){
   if(!cluster||cluster.id===undefined||cluster.id===null||!Array.isArray(cluster.items))continue;
   const items=cluster.items.filter(item=>item&&typeof item==='object');
   const publicRecords=items.filter(item=>!privateItem(item));
   privateItemCount+=items.length-publicRecords.length;
   const groups=new Map(),missing=[];
   for(const item of publicRecords){
    const point=position(item,options);
    if(!point){missing.push(item.id);continue;}
    const key=JSON.stringify([cluster.id,point.lat,point.lng,point.example]);
    if(!groups.has(key))groups.set(key,{...point,key,clusterId:cluster.id,items:[]});
    groups.get(key).items.push(item);
   }
   for(const group of groups.values()){
    const {items:members,...point}=group;
    points.push({...point,itemIds:members.map(item=>item.id),status:status(members)});
    mappedClusters.add(cluster.id);
   }
   unlocatedItemCount+=missing.length;
   const privateOnly=items.length>0&&publicRecords.length===0;
   // Keep partial and private-only clusters reachable through the existing cards.
   if(missing.length||privateOnly)unlocated.push({...cluster,unlocatedItemIds:missing,privateOnly});
  }
  return {points,unlocated,mappedClusterCount:mappedClusters.size,unlocatedItemCount,privateItemCount,
   exampleCount:points.filter(point=>point.example).length};
 }
 // Density for the heat layer: every located record (private ones only street-level, rounded on the server)
 // is counted in a ~400 m cell; only counts and the negative share leave this function, never text.
 function heat(items,options={}){
  const cells=new Map();
  for(const item of Array.isArray(items)?items:[]){
   if(!item||typeof item!=='object')continue;
   const point=position(item,options||{});
   if(!point)continue;
   const key=Math.round(point.lat/.004)+':'+Math.round(point.lng/.006);
   if(!cells.has(key))cells.set(key,{lat:0,lng:0,count:0,negative:0,open:0});
   const cell=cells.get(key);
   cell.lat+=point.lat;cell.lng+=point.lng;cell.count++;
   if(item.sentiment==='negative')cell.negative++;
   if(!done.has(item.status))cell.open++;
  }
  return [...cells.values()].map(c=>({lat:c.lat/c.count,lng:c.lng/c.count,count:c.count,negative:c.negative,open:c.open}));
 }
 const api=Object.freeze({center,bounds,build,heat});
 if(typeof window!=='undefined')window.QalaMapData=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
