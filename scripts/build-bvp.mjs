// Original illustrative BVP-1 exterior. Metres, X forward, Y up, Z left.
// Visual references and limitations are recorded in source-models/bvp/README.md.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { writeFile } from 'node:fs/promises';

const detailed = !process.argv.includes('--blockout');
const groups = new Map();
const parts = [];
const palette = {
  HULL_PAINT: ['#596044', .82, .15],
  FITTINGS_PAINT: ['#51593d', .8, .18],
  REPAIR_PANEL_PAINT: ['#566043', .86, .1],
  WHEELS_PAINT: ['#535a40', .8, .16],
  TRACK_STEEL: ['#33362f', .9, .52],
  TYRE_RUBBER: ['#222723', .96, .01],
  RECESS_DARK: ['#171e1b', .95, .02],
  OPTICS_GLASS: ['#213e43', .19, .45],
  HEADLAMP_GLASS: ['#c7cabb', .2, .4],
};
function add(geo, group, name, position=[0,0,0], rotation=[0,0,0]) {
  geo.rotateX(rotation[0]); geo.rotateY(rotation[1]); geo.rotateZ(rotation[2]); geo.translate(...position);
  const non = geo.index ? geo.toNonIndexed() : geo;
  non.deleteAttribute('uv');
  non.deleteAttribute('uv1');
  if (!non.getAttribute('normal')) non.computeVertexNormals();
  if (!groups.has(group)) groups.set(group,[]);
  groups.get(group).push(non); parts.push({ name, material:group });
}
function box(name, size, pos, group='FITTINGS_PAINT', rotation=[0,0,0], bevel=.008) {
  add(bevel ? new RoundedBoxGeometry(...size,1,bevel) : new THREE.BoxGeometry(...size),group,name,pos,rotation);
}
function cylinder(name, top,bottom,length,pos,group='FITTINGS_PAINT',rotation=[0,0,0],segments=32) {
  add(new THREE.CylinderGeometry(top,bottom,length,segments),group,name,pos,rotation);
}
function pipe(name,a,b,r,group='FITTINGS_PAINT',segments=10) {
  const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),delta=vb.clone().sub(va);
  const g=new THREE.CylinderGeometry(r,r,delta.length(),segments);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
  add(g,group,name,va.add(vb).multiplyScalar(.5).toArray());
}
function polygonExtrusion(name,points,width,group) {
  const shape=new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
  const g=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.012,bevelThickness:.012,curveSegments:1});
  add(g,group,name,[0,0,-width/2]);
}
// A boat-shaped hull: narrowing lower tub, sloped nose and inward-sloping upper sides.
function hull() {
  const rings = [
    [-3.28,.55,1.03,1.17,1.41,1.52,1.12],
    [1.72,.48,1.03,1.17,1.41,1.52,1.12],
    [3.34,.78,1.13,.98,1.4,1.04,1.36],
  ];
  const pts=rings.map(([x,b,l,s,w,t,r])=>[[x,b,-l],[x,b,l],[x,s,w],[x,t,r],[x,t,-r],[x,s,-w]]);
  const out=[];
  const tri=(a,b,c)=>out.push(...a,...b,...c);
  for(let j=0;j<pts.length-1;j++) for(let k=0;k<6;k++) {
    const n=(k+1)%6;tri(pts[j][k],pts[j+1][k],pts[j+1][n]);tri(pts[j][k],pts[j+1][n],pts[j][n]);
  }
  for(let i=1;i<5;i++){tri(pts[0][0],pts[0][i+1],pts[0][i]);tri(pts.at(-1)[0],pts.at(-1)[i],pts.at(-1)[i+1]);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(out,3));g.computeVertexNormals();
  add(g,'HULL_PAINT','Sloped welded hull');
}
hull();
const roadX=[-2.30,-1.46,-.62,.22,1.06,1.90];
for(const s of [-1,1]) {
  const z=s*1.235;
  // Six road wheels per side, with separate rubber rims and recessed hubs.
  for(let i=0;i<roadX.length;i++) {
    const x=roadX[i];
    cylinder(`Road wheel tyre ${s}/${i+1}`,.338,.338,.235,[x,.425,z],'TYRE_RUBBER',[Math.PI/2,0,0]);
    cylinder(`Road wheel disc ${s}/${i+1}`,.288,.288,.255,[x,.425,z],'WHEELS_PAINT',[Math.PI/2,0,0]);
    cylinder(`Road wheel hub ${s}/${i+1}`,.102,.116,.055,[x,.425,z+s*.153],'WHEELS_PAINT',[Math.PI/2,0,0]);
    if(detailed) for(let k=0;k<8;k++) {
      const a=k*Math.PI/4;
      cylinder('Wheel bolt',.017,.017,.012,[x+Math.cos(a)*.192,.425+Math.sin(a)*.192,z+s*.135],'TRACK_STEEL',[Math.PI/2,0,0],6);
    }
  }
  for(const [x,y] of [[-2.84,.57],[2.71,.65]]) {
    cylinder('End wheel',.285,.285,.24,[x,y,z],'TRACK_STEEL',[Math.PI/2,0,0]);
    cylinder('End wheel face',.223,.223,.26,[x,y,z],'WHEELS_PAINT',[Math.PI/2,0,0]);
    cylinder('End wheel hub',.088,.088,.29,[x,y,z],'WHEELS_PAINT',[Math.PI/2,0,0]);
    if(detailed) for(let k=0;k<12;k++){
      const a=k*Math.PI/6;
      box('Sprocket tooth',[.07,.075,.21],[x+Math.cos(a)*.292,y+Math.sin(a)*.292,z],'TRACK_STEEL',[0,0,a],0);
    }
  }
  // Closed track loop follows the raised end wheels and low road-wheel run.
  const path=new THREE.CurvePath();
  const corners=[[-2.82,.065],[2.40,.065],[3.025,.52],[3.03,.79],[2.73,1.01],[-2.85,.955],[-3.135,.73],[-3.14,.37],[-2.82,.065]];
  for(let i=0;i<corners.length-1;i++) path.add(new THREE.LineCurve3(new THREE.Vector3(corners[i][0],corners[i][1],z),new THREE.Vector3(corners[i+1][0],corners[i+1][1],z)));
  const count=detailed?112:62;
  for(let i=0;i<count;i++) {
    const t=(i+.5)/count, p=path.getPoint(t),tangent=path.getTangent(t);const a=Math.atan2(tangent.y,tangent.x);
    box('Individual track shoe',[path.getLength()/count*.98,.065,.37],p.toArray(),'TRACK_STEEL',[0,0,a],0);
    if(detailed)box('Track grouser',[.032,.026,.39],[p.x-Math.sin(a)*.04,p.y+Math.cos(a)*.04,p.z],'TRACK_STEEL',[0,0,a],0);
  }
  // Segmented thin side fenders. The near rear panel is the restoration demonstrator.
  for(let i=0;i<5;i++) {
    const x=-2.66+i*1.03;
    box('Fender top',[1.005,.055,.40],[x,1.147,s*1.292]);
    if(s===1&&i===1) {
      const panel=new THREE.BoxGeometry(1.00,.22,.032,20,5,1);
      add(panel,'REPAIR_PANEL_PAINT','Repairable external fender panel',[x,1.025,s*1.475]);
    } else box('Fender skirt',[1.005,.22,.032],[x,1.025,s*1.475]);
  }
}
// Low, tapered BVP-1 turret; deliberately not the tall silhouette of a main battle tank.
cylinder('Turret ring',.72,.72,.07,[-.28,1.565,0],'RECESS_DARK');
cylinder('Conical turret',.48,.73,.415,[-.28,1.80,0],'HULL_PAINT',[0,Math.PI/32,0],48);
cylinder('Turret roof',.485,.485,.045,[-.28,2.025,0],'HULL_PAINT');
box('External mantlet',[.35,.25,.39],[.37,1.84,0],'FITTINGS_PAINT',[0,0,-.05]);
pipe('Display barrel',[.45,1.85,0],[2.08,1.90,0],.048);
pipe('Barrel root',[.42,1.85,0],[.84,1.864,0],.078);
pipe('Muzzle exterior',[1.98,1.897,0],[2.13,1.902,0],.065);
cylinder('Muzzle recess',.043,.043,.003,[2.134,1.902,0],'RECESS_DARK',[0,0,-Math.PI/2],24);
// Characteristic raised trim vane across the sloping front.
polygonExtrusion('Bow trim vane',[[2.79,1.13],[3.29,1.025],[3.29,1.072],[2.79,1.177]],2.60,'FITTINGS_PAINT');

if(detailed) {
  // Longitudinal reinforcement strips on the glacis.
  for(let i=0;i<9;i++) box('Glacis reinforcement',[1.07,.025,.028],[2.30,1.363,-.95+i*.236],'FITTINGS_PAINT',[0,0,-.282],.004);
  // Driver and commander's hatches on one side of the front deck.
  for(const [x,z,r] of [[1.16,.65,.28],[.35,.72,.26]]) {
    cylinder('Deck hatch shadow',r+.024,r+.024,.015,[x,1.534,z],'RECESS_DARK');
    cylinder('Deck hatch',r,r,.05,[x,1.564,z]);
    pipe('Hatch handle',[x-.07,1.605,z],[x+.07,1.605,z],.012);
    box('Hatch periscope housing',[.15,.065,.11],[x+.24,1.58,z]);
    box('Hatch periscope glass',[.014,.034,.076],[x+.32,1.59,z],'OPTICS_GLASS', [0,0,0],0);
  }
  cylinder('Turret hatch surround',.255,.255,.028,[-.37,2.057,0],'RECESS_DARK');
  cylinder('Turret hatch',.235,.235,.035,[-.37,2.082,0]);
  pipe('Turret hatch handle',[-.44,2.114,0],[-.30,2.114,0],.012);
  box('Turret sight cover',[.24,.12,.19],[.035,2.061,.22]);
  box('Turret sight glass',[.013,.054,.124],[.16,2.073,.22],'OPTICS_GLASS',[0,0,0],0);
  // Rear troop roof hatches: visible seams, hinges and handles.
  for(const x of [-2.63,-1.66]) for(const z of [-.57,.57]) {
    box('Troop hatch recess',[.81,.018,.88],[x,1.539,z],'RECESS_DARK');
    box('Troop hatch',[.776,.046,.849],[x,1.568,z]);
    for(const dz of [-.26,.26]) cylinder('Troop hatch hinge',.035,.035,.14,[x-.392,1.593,z+dz],'FITTINGS_PAINT',[Math.PI/2,0,0],12);
    pipe('Troop hatch handle',[x+.18,1.605,z-.06],[x+.18,1.605,z+.06],.013);
  }
  // Engine deck slats and side air intake.
  box('Engine deck frame',[1.33,.035,.71],[.98,1.557,-.62]);
  box('Engine deck recess',[1.24,.008,.61],[.98,1.58,-.62],'RECESS_DARK');
  for(let i=0;i<16;i++)box('Cooling louvre',[.036,.025,.585],[.4+i*.077,1.603,-.62],'FITTINGS_PAINT',[0,0,.24],0);
  box('Side exhaust guard',[.54,.105,.24],[.74,1.57,-1.14]);
  for(let i=0;i<7;i++)box('Exhaust slit',[.04,.028,.011],[.52+i*.07,1.59,-1.267],'RECESS_DARK',[0,0,0],0);
  // Recessed side ports and vision blocks follow the rear upper hull.
  for(const s of [-1,1]) for(const x of [-2.75,-1.88,-1.01]) {
    cylinder('Side circular port',.071,.071,.036,[x,1.303,s*1.288],'FITTINGS_PAINT',[s*Math.PI/2.5,0,0],20);
    box('Side vision surround',[.24,.065,.06],[x,1.465,s*1.168],'FITTINGS_PAINT',[s*.7,0,0]);
    box('Side vision glass',[.164,.025,.009],[x,1.485,s*1.202],'OPTICS_GLASS',[s*.7,0,0],0);
    pipe('Side grab rail',[x-.27,1.242,s*1.405],[x+.29,1.242,s*1.405],.013);
  }
  // Two broad rear access doors with relief, hinges, handles and tail lamps.
  for(const s of [-1,1]) {
    box('Rear door recess',[.018,.86,.96],[-3.296,1.024,s*.525],'RECESS_DARK');
    box('Rear door',[.095,.80,.907],[-3.342,1.024,s*.525]);
    box('Rear door upper relief',[.035,.43,.60],[-3.399,1.13,s*.525]);
    for(const y of [.77,1.32])cylinder('Rear door hinge',.036,.036,.15,[-3.41,y,s*.974],'FITTINGS_PAINT',[0,0,0],12);
    pipe('Rear door handle',[-3.415,1.09,s*.16],[-3.415,1.25,s*.16],.016);
    box('Tail lamp surround',[.05,.12,.14],[-3.319,1.35,s*1.16],'RECESS_DARK');
    // Protected headlamps at the bow corners.
    cylinder('Headlamp housing',.086,.086,.12,[2.66,1.315,s*1.10],'FITTINGS_PAINT',[0,0,-Math.PI/2],20);
    cylinder('Headlamp lens',.067,.067,.005,[2.724,1.315,s*1.10],'HEADLAMP_GLASS',[0,0,-Math.PI/2],20);
    pipe('Lamp guard',[2.68,1.21,s*.995],[2.68,1.45,s*.995],.014);
    pipe('Lamp guard',[2.68,1.45,s*.995],[2.68,1.45,s*1.205],.014);
    pipe('Lamp guard',[2.68,1.45,s*1.205],[2.68,1.21,s*1.205],.014);
    // Tow eyes are exterior visual detail only.
    add(new THREE.TorusGeometry(.068,.019,8,18),'FITTINGS_PAINT','Bow tow eye',[3.28,.88,s*.90],[0,Math.PI/2,0]);
    for(let i=0;i<9;i++)cylinder('Fender fastener',.015,.015,.008,[-2.98+i*.57,1.105,s*1.50],'TRACK_STEEL',[Math.PI/2,0,0],6);
  }
  // A short flexible aerial stays within a compact web silhouette.
  cylinder('Aerial base',.04,.06,.13,[-.59,2.105,-.29]);
  pipe('Aerial',[-.59,2.165,-.29],[-.72,2.68,-.29],.007,'TRACK_STEEL',6);
}

const doc = new Document();
doc.getRoot().getAsset().generator='APTLAK / original BVP-1 illustration';
doc.getRoot().setExtras({subject:'BVP-1 illustrative exterior', roadWheelsPerSide:6, units:'metres', frontAxis:'+X', authored:true, detail:detailed?'full':'blockout'});
const buffer=doc.createBuffer();const scene=doc.createScene('APTLAK BVP-1');
let triangles=0;
for(const [name,geos]of groups){
  const g=mergeGeometries(geos);const [hex,roughness,metalness]=palette[name];
  const c=new THREE.Color(hex);const material=doc.createMaterial(name).setBaseColorFactor([...c.toArray(),1]).setRoughnessFactor(roughness).setMetallicFactor(metalness).setDoubleSided(false);
  const position=doc.createAccessor().setType('VEC3').setArray(g.getAttribute('position').array).setBuffer(buffer);
  const normal=doc.createAccessor().setType('VEC3').setArray(g.getAttribute('normal').array).setBuffer(buffer);
  const primitive=doc.createPrimitive().setAttribute('POSITION',position).setAttribute('NORMAL',normal).setMaterial(material);
  const mesh=doc.createMesh(name).addPrimitive(primitive);scene.addChild(doc.createNode(name).setMesh(mesh));
  triangles+=position.getCount()/3;
}
const output=detailed?'public/models/bvp-restoration.glb':'source-models/bvp/blockout.glb';
await new NodeIO().write(output,doc);
await writeFile(detailed?'source-models/bvp/geometry-manifest.json':'source-models/bvp/blockout-manifest.json',JSON.stringify({output,triangles,drawCalls:groups.size,parts},null,2));
console.log(JSON.stringify({output,triangles,materials:groups.size,parts:parts.length}));
