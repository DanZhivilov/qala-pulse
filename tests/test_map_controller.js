'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../dist/problem-map.js'),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const center=[52.2873,76.9674],bounds=[[52.18,76.80],[52.40,77.12]];
const point=(clusterId,patch={})=>({key:clusterId,clusterId,lat:52.2873,lng:76.9674,
 itemIds:[clusterId+'-item'],example:true,status:'review',...patch});

function harness(failure){
 const calls={maps:[],tiles:[],layers:[],markers:[],zoomControls:[],scaleControls:[]};
 class Events{
  constructor(){this.events=new Map();}
  on(name,fn){if(!this.events.has(name))this.events.set(name,[]);this.events.get(name).push(fn);return this;}
  emit(name,event={}){for(const fn of this.events.get(name)||[])fn(event);return this;}
 }
 function latLngBounds(positions){
  const latitudes=positions.map(p=>p[0]),longitudes=positions.map(p=>p[1]);
  return {pad(){return this;},getCenter(){return {
   lat:(Math.min(...latitudes)+Math.max(...latitudes))/2,
   lng:(Math.min(...longitudes)+Math.max(...longitudes))/2
  };}};
 }
 class FakeMap extends Events{
  constructor(element,options){super();this.element=element;this.options=options;this.zoom=13;
   this.center={lat:center[0],lng:center[1]};this.views=[];this.fits=[];this.removeCount=0;this.invalidations=[];}
  remove(){this.removeCount++;this.events.clear();}
  getCenter(){return this.center;}
  getZoom(){return this.zoom;}
  setView(position,zoom,options){
   this.views.push({position:plain(position),zoom,options:plain(options)});
   const previous=this.zoom;this.center={lat:position[0],lng:position[1]};this.zoom=zoom;
   if(previous!==zoom)this.emit('zoomend');this.emit('moveend');return this;
  }
  fitBounds(positions,options){
   this.fits.push({positions:plain(positions),options:plain(options)});
   const middle=latLngBounds(positions).getCenter();
   return this.setView([middle.lat,middle.lng],options.maxZoom,{animate:false});
  }
  project(position,zoom){
   // Leaflet's Web Mercator pixel spacing, enough to exercise the 46 px grouping.
   const scale=256*2**zoom,sin=Math.sin(position[0]*Math.PI/180);
   return {x:(position[1]+180)/360*scale,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale};
  }
  invalidateSize(options){this.invalidations.push(options);return this;}
 }
 class FakeTile extends Events{
  constructor(url,options){super();this.url=url;this.options=options;this.redrawCount=0;}
  addTo(map){this.map=map;return this;}
  redraw(){this.redrawCount++;return this;}
 }
 class FakeLayer{
  constructor(){this.markers=[];}
  addTo(map){if(failure==='layer')throw Error('Layer failed');this.map=map;return this;}
  clearLayers(){this.markers=[];}
  eachLayer(fn){this.markers.forEach(fn);}
 }
 class FakeMarker extends Events{
  constructor(position,options){
   super();this.position=plain(position);this.options=options;
   const classes=new Set(),attributes={};
   this.element={attributes,classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)},
    setAttribute:(name,value)=>{attributes[name]=value;}};
  }
  addTo(layer){layer.markers.push(this);return this;}
  getElement(){return this.element;}
 }
 const L={
  map(element,options){if(failure==='map')throw Error('Map failed');const map=new FakeMap(element,options);calls.maps.push(map);return map;},
  latLngBounds,
  tileLayer(url,options){if(failure==='tile')throw Error('Tile initialization failed');const tile=new FakeTile(url,options);calls.tiles.push(tile);return tile;},
  layerGroup(){const layer=new FakeLayer();calls.layers.push(layer);return layer;},
  marker(position,options){const marker=new FakeMarker(position,options);calls.markers.push(marker);return marker;},
  divIcon:options=>options,
  control:{
   zoom(options){calls.zoomControls.push(options);return {addTo(){return this;}};},
   scale(options){calls.scaleControls.push(options);return {addTo(){return this;}};}
  }
 };
 const window={L:failure==='missing'?undefined:L},env=vm.createContext({window});
 vm.runInContext(source,env);
 const controller=window.QalaProblemMap;
 const mount=options=>controller.mount({element:{id:'test-map'},points:[],center,bounds,...options});
 return {controller,mount,calls,window};
}
let tests=0;
function test(name,fn){fn();tests++;console.log('PASS '+name);}

test('Remount and explicit destroy release each Leaflet map exactly once',()=>{
 const h=harness();assert.equal(h.mount({points:[point('first')]}),true);
 const first=h.calls.maps[0];assert.equal(first.removeCount,0);
 assert.equal(h.mount({points:[point('second')]}),true);
 assert.equal(first.removeCount,1);assert.equal(h.calls.maps.length,2);
 assert.equal(h.calls.layers[1].markers.length,1);
 h.controller.destroy();h.controller.destroy();
 assert.equal(h.calls.maps[1].removeCount,1);
 h.controller.retry();h.controller.reset(center);h.controller.focus([point('later')]);
 assert.equal(h.calls.tiles[1].redrawCount,0);
});
test('Missing library or target reports fallback instead of retaining the old map',()=>{
 const missing=harness('missing'),errors=[];
 assert.equal(missing.mount({onError:error=>errors.push(error)}),false);
 assert.deepEqual(errors,['library']);assert.equal(missing.calls.maps.length,0);
 const h=harness();h.mount({});
 assert.equal(h.mount({element:null,onError:error=>errors.push(error)}),false);
 assert.equal(h.calls.maps[0].removeCount,1);
 assert.equal(h.calls.maps.length,1);
 assert.equal(errors.at(-1),'library');
});
test('Failed initialization removes a partially created map before fallback',()=>{
 for(const failure of ['tile','layer']){
  const h=harness(failure),errors=[];
  assert.equal(h.mount({onError:error=>errors.push(error)}),false);
  assert.equal(h.calls.maps.length,1);
  assert.equal(h.calls.maps[0].removeCount,1);
  assert.deepEqual(errors,['library']);
  h.controller.destroy();assert.equal(h.calls.maps[0].removeCount,1);
 }
});
test('Tile failure remains visible until a complete successful loading cycle',()=>{
 const h=harness(),errors=[];h.mount({onError:error=>errors.push(error)});
 const tile=h.calls.tiles[0];
 tile.emit('loading');tile.emit('tileerror');tile.emit('load');
 assert.deepEqual(errors,['tiles']);
 tile.emit('loading');tile.emit('load');
 assert.deepEqual(errors,['tiles',null]);
 tile.emit('loading');tile.emit('tileerror');tile.emit('tileerror');tile.emit('load');
 assert.equal(errors.at(-1),'tiles');
 h.controller.retry();assert.equal(tile.redrawCount,1);
 tile.emit('loading');tile.emit('load');assert.equal(errors.at(-1),null);
});
test('Base tile requests use only OSM tile coordinates and limit cross-origin referrers',()=>{
 const h=harness();
 h.mount({points:[point('secret-cluster',{itemIds:['secret-record'],text:'private request text',address:'private exact address'})]});
 const {url,options}=h.calls.tiles[0];
 assert.equal(url,'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
 assert.equal(options.referrerPolicy,'strict-origin-when-cross-origin');
 assert.doesNotMatch(JSON.stringify({url,options}),/secret-cluster|secret-record|private request text|private exact address/);
 assert.match(options.attribution,/https:\/\/www\.openstreetmap\.org\/copyright/);
 assert.equal(h.calls.maps[0].options.attributionControl,true);
});
test('Nearby verified positions group at zoom 13 and separate at zoom 14',()=>{
 const h=harness(),a=point('a'),b=point('b',{lng:76.9744});
 h.mount({points:[a,b],view:{center,zoom:13}});
 const map=h.calls.maps[0],layer=h.calls.layers[0];
 assert.equal(layer.markers.length,1);
 map.setView(center,14,{animate:false});
 assert.equal(layer.markers.length,2);
 assert.deepEqual(plain(layer.markers.map(marker=>marker.position)),[[a.lat,a.lng],[b.lat,b.lng]]);
 map.setView(center,13,{animate:false});assert.equal(layer.markers.length,1);
});
test('Marker selection returns original records and cluster IDs, including grouped multi-position problems',()=>{
 const h=harness(),a=point('a'),b=point('b',{lng:76.9744}),again=point('a',{key:'a-other',lng:76.9704,itemIds:['a-second']});
 let selected;
 h.mount({points:[a,b,again],view:{center,zoom:13},onSelect:members=>{selected=members;}});
 const marker=h.calls.layers[0].markers[0];marker.emit('click');
 assert.equal(selected.length,3);
 assert.equal(selected[0],a);assert.equal(selected[1],b);assert.equal(selected[2],again);
 assert.deepEqual(plain(selected.flatMap(p=>p.itemIds)),['a-item','b-item','a-second']);
 assert.deepEqual(plain(selected.map(p=>p.clusterId)),['a','b','a']);
 assert.match(marker.options.title,/: 2 ·/);
});
test('Map controls and keyboard marker descriptions use the requested language',()=>{
 const words={'Увеличить карту':'Zoom in','Уменьшить карту':'Zoom out','Проблем в этой точке':'Problems here',
  'Демонстрационное обращение':'Demo request','Подтверждённая точка':'Verified location'};
 const h=harness();h.mount({points:[point('demo')],translate:text=>words[text]||text});
 assert.equal(h.calls.zoomControls[0].zoomInTitle,'Zoom in');
 assert.equal(h.calls.zoomControls[0].zoomOutTitle,'Zoom out');
 const marker=h.calls.layers[0].markers[0];
 assert.equal(marker.options.keyboard,true);
 assert.equal(marker.options.title,'Problems here: 1 · Demo request');
 assert.equal(marker.options.alt,marker.options.title);
 assert.equal(marker.element.attributes['aria-label'],marker.options.title);
 h.mount({points:[point('verified',{example:false})],translate:text=>words[text]||text});
 assert.equal(h.calls.layers[1].markers[0].options.title,'Problems here: 1 · Verified location');
});
test('Initial populated view fits verified positions and empty view uses the city center',()=>{
 const h=harness(),a=point('a'),b=point('b',{lat:52.31,lng:76.98});
 h.mount({points:[a,b]});
 const initial=h.calls.maps[0];
 assert.equal(initial.fits.length,1);
 assert.deepEqual(initial.fits[0].positions,[[a.lat,a.lng],[b.lat,b.lng]]);
 assert.equal(initial.fits[0].options.maxZoom,14);
 assert.equal(initial.invalidations.length,1);
 h.mount({points:[]});
 const empty=h.calls.maps[1];assert.equal(empty.fits.length,0);
 assert.deepEqual(empty.views[0].position,center);assert.equal(empty.views[0].zoom,13);
});
test('Saved viewport is restored, move events persist it, and reset/focus/retry use the active map',()=>{
 const h=harness(),saved={center:[52.31,76.98],zoom:15},changes=[];
 h.mount({points:[point('a')],view:saved,onViewChange:view=>changes.push(plain(view))});
 const map=h.calls.maps[0];
 assert.equal(map.fits.length,0);
 assert.deepEqual(map.views[0].position,saved.center);assert.equal(map.views[0].zoom,15);
 assert.deepEqual(changes.at(-1),saved);
 map.setView([52.32,76.99],16,{animate:false});
 assert.deepEqual(changes.at(-1),{center:[52.32,76.99],zoom:16});
 h.controller.reset(center);
 assert.deepEqual(changes.at(-1),{center,zoom:13});
 const target=[point('focus',{lat:52.2955611,lng:76.9481558})];
 h.controller.focus(target);assert.equal(map.fits.at(-1).options.maxZoom,16);
 assert.deepEqual(map.fits.at(-1).positions,[[target[0].lat,target[0].lng]]);
 const fitCount=map.fits.length;h.controller.focus([]);assert.equal(map.fits.length,fitCount);
 h.controller.retry();assert.equal(h.calls.tiles[0].redrawCount,1);
});
console.log(`\n${tests} map-controller checks passed.`);
