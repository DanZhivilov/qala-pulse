'use strict';
/* Leaflet is vendored locally. Only visible base-map tiles are requested;
   records, addresses and their text never leave the application. */
(() => {
 let active=null;
 function destroy(){if(active){active.map.remove();active=null;}}
 function mount({element,points,heat=[],layerMode='points',center,bounds,view,translate,onSelect,onViewChange,onError}){
  destroy();
  const L=window.L,T=translate||((s)=>s);
  if(!L||!element){onError?.('library');return false;}
  try{
   const map=L.map(element,{zoomControl:false,scrollWheelZoom:false,minZoom:11,maxZoom:18,
    maxBounds:L.latLngBounds(bounds).pad(.25),maxBoundsViscosity:.8,attributionControl:true});
   active={map,points};
   const tile=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,noWrap:true,keepBuffer:1,updateWhenIdle:true,updateWhenZooming:false,
    referrerPolicy:'strict-origin-when-cross-origin',
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
   });
   const layer=L.layerGroup().addTo(map);
   active={map,tile,layer,points};
   L.control.zoom({position:'topleft',zoomInTitle:T('Увеличить карту'),zoomOutTitle:T('Уменьшить карту')}).addTo(map);
   L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
   let failures=0;
   tile.on('loading',()=>{failures=0;});
   tile.on('tileerror',()=>{failures++;onError?.('tiles');});
   tile.on('load',()=>{if(!failures)onError?.(null);});
   function drawHeat(){
    // Density circles: size grows with the number of records, colour shows the negative share.
    for(const cell of heat){
     const share=cell.count?cell.negative/cell.count:0;
     const color=share>=.6?'#d64545':share>=.3?'#e8902a':'#3a9d5d';
     const circle=L.circle([cell.lat,cell.lng],{radius:140+90*Math.sqrt(cell.count),color,weight:1,opacity:.7,fillColor:color,
      fillOpacity:Math.min(.65,.22+.07*cell.count),interactive:true}).addTo(layer);
     circle.bindTooltip(T('Обращений')+': '+cell.count+' · '+T('негатив')+' '+Math.round(share*100)+'% · '+T('не решено')+': '+cell.open,{direction:'top'});
    }
   }
   function draw(){
    layer.clearLayers();
    if(layerMode==='heat'){drawHeat();return;}
    // Group nearby screen positions; the original, verified positions remain
    // in each group and are restored as users zoom in.
    const groups=[];
    for(const point of points){
     const px=map.project([point.lat,point.lng],map.getZoom());
     let group=groups.find(g=>Math.hypot(g.x-px.x,g.y-px.y)<46);
     if(!group){group={x:px.x,y:px.y,points:[]};groups.push(group);}
     group.points.push(point);
    }
    for(const group of groups){
     const members=group.points,ids=[...new Set(members.map(p=>p.clusterId))];
     const status=members.every(p=>p.status==='resolved')?'resolved':members.some(p=>p.status==='working')?'working':'review';
     const example=members.some(p=>p.example),pos=members.length===1?[members[0].lat,members[0].lng]:L.latLngBounds(members.map(p=>[p.lat,p.lng])).getCenter();
     const title=T('Проблем в этой точке')+': '+ids.length+' · '+T(example?'Демонстрационное обращение':'Подтверждённая точка');
     const marker=L.marker(pos,{keyboard:true,title,alt:title,riseOnHover:true,icon:L.divIcon({className:'problem-map-marker',html:`<span class="map-pin ${status}${example?' example':''}${members.length>1?' grouped':''}"><b>${ids.length}</b></span>`,iconSize:[42,42],iconAnchor:[21,21]})}).addTo(layer);
     marker.on('click',()=>{
      layer.eachLayer(m=>m.getElement()?.classList.remove('active'));
      marker.getElement()?.classList.add('active');
      onSelect?.(members);
     });
     marker.getElement()?.setAttribute('aria-label',title);
    }
   }
   map.on('zoomend',draw);
   map.on('moveend',()=>onViewChange?.({center:[map.getCenter().lat,map.getCenter().lng],zoom:map.getZoom()}));
   if(view)map.setView(view.center,view.zoom,{animate:false});
   else if((layerMode==='heat'?heat:points).length)map.fitBounds((layerMode==='heat'?heat:points).map(p=>[p.lat,p.lng]),{padding:[34,34],maxZoom:14,animate:false});
   else map.setView(center,13,{animate:false});
   tile.addTo(map);draw();map.invalidateSize({pan:false});
   return true;
  }catch(error){destroy();onError?.('library');return false;}
 }
 function reset(center){if(active)active.map.setView(center,13,{animate:false});}
 function retry(){if(active)active.tile.redraw();}
 function focus(points){if(active&&points.length)active.map.fitBounds(points.map(p=>[p.lat,p.lng]),{padding:[35,35],maxZoom:16,animate:false});}
 window.QalaProblemMap=Object.freeze({mount,destroy,reset,retry,focus});
})();
