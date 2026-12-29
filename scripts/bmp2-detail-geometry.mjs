import * as THREE from 'three';
import {weldPrimitive,simplifyPrimitive} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Small exterior repairs fitted to the scan. These are presentation geometry,
// not calibrated mechanical parts or a reconstruction of internal mechanisms.
export function addExteriorDetails(doc, scene) {
  const buckets=new Map();
  const materials={
    DETAIL_PAINT:doc.createMaterial('DETAIL_PAINT').setBaseColorFactor([.24,.29,.32,1]).setRoughnessFactor(.85).setMetallicFactor(.12).setExtras({refinedDetail:true,paintable:true}),
    DETAIL_DARK:doc.createMaterial('DETAIL_DARK').setBaseColorFactor([.018,.024,.026,1]).setRoughnessFactor(.57).setMetallicFactor(.25).setExtras({refinedDetail:true,paintable:false}),
    DETAIL_TRACK:doc.createMaterial('DETAIL_TRACK').setBaseColorFactor([.058,.064,.061,1]).setRoughnessFactor(.88).setMetallicFactor(.55).setExtras({refinedDetail:true,paintable:false})
  };
  function add(geometry,material,position,quaternion=new THREE.Quaternion()) {
    geometry.applyQuaternion(quaternion);geometry.translate(...position);
    if(!buckets.has(material))buckets.set(material,[]);
    buckets.get(material).push(geometry.index?geometry.toNonIndexed():geometry);
  }
  function box(size,pos,mat='DETAIL_PAINT',q){add(new RoundedBoxGeometry(...size,1,Math.min(...size)*.22),mat,pos,q);}
  function cylinder(radius,depth,pos,mat='DETAIL_PAINT',axis=[1,0,0]){add(new THREE.CylinderGeometry(radius,radius,depth,32),mat,pos,new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...axis).normalize()));}
  function ring(radius,tube,pos,mat='DETAIL_PAINT',axis=[1,0,0]){add(new THREE.TorusGeometry(radius,tube,6,40),mat,pos,new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(...axis).normalize()));}

  // Circular cover with a defined rim, dark inset and its support.
  const cap=[-.674,2.312,.378];
  box([.145,.16,.19],[-.725,2.127,.378]);
  cylinder(.169,.048,cap,'DETAIL_PAINT',[1,.16,0]);
  cylinder(.143,.010,[-.646,2.316,.378],'DETAIL_DARK',[1,.16,0]);
  ring(.155,.009,[-.640,2.318,.378]);
  box([.105,.032,.30],[-.71,2.167,.378]);
  for(const z of [.251,.505])cylinder(.018,.045,[-.687,2.189,z]);

  // Rectangular top housing and its overhanging lid, matched to the scanned envelope.
  box([.325,.207,.172],[-1.06,2.247,-.107]);
  box([.371,.032,.232],[-1.065,2.370,-.105]);
  box([.21,.125,.013],[-1.06,2.253,-.012],'DETAIL_DARK');
  box([.024,.168,.018],[-1.185,2.253,.004]);
  box([.024,.168,.018],[-.935,2.253,.004]);
  box([.28,.023,.018],[-1.06,2.33,.004]);
  box([.28,.023,.018],[-1.06,2.17,.004]);

  // Replace the photographed floor/contact fragments with actual continuous lower track links.
  const trackPath=new THREE.CurvePath();
  const contour=[[-2.63,.43],[-2.44,.26],[-2.30,.205],[1.69,.205],[1.80,.275],[1.965,.45]].map(([x,y])=>new THREE.Vector3(x,y,0));
  for(let i=1;i<contour.length;i++)trackPath.add(new THREE.LineCurve3(contour[i-1],contour[i]));
  const count=Math.ceil(trackPath.getLength()/.106);
  for(const side of [-1,1])for(let i=0;i<count;i++){
    const t=(i+.5)/count,p=trackPath.getPointAt(t),tangent=trackPath.getTangentAt(t);
    const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.atan2(tangent.y,tangent.x));
    const z=side>0?1.16:-1.25;
    box([.099,.050,.326],[p.x,p.y,z],'DETAIL_TRACK',q);
    for(const edge of [-1,1]){
      const offset=new THREE.Vector3(0,.028,edge*.132).applyQuaternion(q);
      box([.043,.024,.035],[p.x+offset.x,p.y+offset.y,z+offset.z],'DETAIL_TRACK',q);
    }
  }
  let triangles=0;
  const buffer=doc.getRoot().listBuffers()[0];
  for(const [name,geometries] of buckets){
    const geometry=mergeGeometries(geometries,false);
    const primitive=doc.createPrimitive().setMaterial(materials[name]);
    for(const [threeName,gltfName] of [['position','POSITION'],['normal','NORMAL'],['uv','TEXCOORD_0']]){
      const attribute=geometry.getAttribute(threeName);
      primitive.setAttribute(gltfName,doc.createAccessor(`${name}_${gltfName}`).setType(attribute.itemSize===2?'VEC2':'VEC3').setArray(attribute.array).setBuffer(buffer));
    }
    const indices=new Uint32Array(geometry.getAttribute('position').count);for(let i=0;i<indices.length;i++)indices[i]=i;
    primitive.setIndices(doc.createAccessor(`${name}_indices`).setType('SCALAR').setArray(indices).setBuffer(buffer));
    weldPrimitive(primitive);
    simplifyPrimitive(primitive,{simplifier:MeshoptSimplifier,ratio:.4,error:.00003});
    triangles+=primitive.getIndices().getCount()/3;
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
  }
  return {trackLinksPerSide:count,detailTriangles:triangles,refinedHousings:2};
}
