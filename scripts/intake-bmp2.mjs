import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, transformPrimitive, simplify, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { writeFile } from 'node:fs/promises';
import { addExteriorDetails } from './bmp2-detail-geometry.mjs';

const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc=await io.read('source-models/bvp-realistic/bmp2-scan-source.glb');
const root=doc.getRoot(), oldNodes=root.listNodes(), oldScenes=root.listScenes();
const bounds=getBounds(oldScenes[0]);
const size=bounds.max.map((n,i)=>n-bounds.min[i]);
const scale=6.9/Math.max(size[0],size[2]);
const matrix=new THREE.Matrix4().makeRotationY(Math.PI/2).multiply(new THREE.Matrix4().makeScale(scale,scale,scale)).multiply(new THREE.Matrix4().makeTranslation(-(bounds.min[0]+bounds.max[0])/2,-bounds.min[1],-(bounds.min[2]+bounds.max[2])/2));
const scene=doc.createScene('BMP-2 / pervonharke');
let removed=0, straightened=0, removedHousingTriangles=0;
const barrelCenters=[[.49,2.058,-.170],[.62,2.119,-.116],[.78,2.136,-.121],[.92,2.172,-.119],[1.07,2.202,-.143],[1.26,2.264,-.154],[1.37,2.285,-.168],[1.52,2.346,-.172],[1.68,2.376,-.171],[1.84,2.397,-.186],[1.96,2.422,-.189]];
function scanCenter(x){const i=Math.max(1,barrelCenters.findIndex(p=>p[0]>=x));const a=barrelCenters[i-1],b=barrelCenters[i];const t=Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0])));return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}

for(const node of oldNodes) {
  const mesh=node.getMesh();if(!mesh)continue;
  const transform=matrix.clone().multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
  for(const primitive of mesh.listPrimitives()) {
    transformPrimitive(primitive,transform.toArray());
    const pos=primitive.getAttribute('POSITION');
    const indices=primitive.getIndices();const array=indices.getArray(), kept=[];
    // Remove contact-zone scan debris and the two damaged upper housings.
    for(let i=0;i<array.length;i+=3) {
      const y=Math.max(pos.getArray()[array[i]*3+1],pos.getArray()[array[i+1]*3+1],pos.getArray()[array[i+2]*3+1]);
      const a=pos.getArray();
      const inHousing=(v)=>{const x=a[v*3],h=a[v*3+1],z=a[v*3+2];return (h>2.105&&x>-.88&&x<-.49&&z>.18&&z<.58)||(h>2.105&&x>-1.315&&x<-.825&&z>-.23&&z<.025);};
      if([array[i],array[i+1],array[i+2]].some(inHousing)){removedHousingTriangles++;continue;}
      if(y<.205){removed++;continue;}
      kept.push(array[i],array[i+1],array[i+2]);
    }
    indices.setArray(new Uint32Array(kept));
    // Regularize the visibly bent scan of the exterior barrel; keep its original UVs.
    const points=pos.getArray(), normal=primitive.getAttribute('NORMAL')?.getArray();
    for(let i=0;i<points.length;i+=3) {
      points[i+1]=Math.max(.205,points[i+1]);
      const x=points[i], y=points[i+1], z=points[i+2];
      const cy=1.933+.255*x, cz=-.164-.013*x;
      const [oldY,oldZ]=scanCenter(Math.min(1.96,x));
      const dy=y-oldY, dz=z-oldZ, r=Math.hypot(dy,dz);
      if(x<.48||x>2.03||r>.11||r<.0001)continue;
      const blend=Math.min(1,(x-.48)/.16), radius=x>1.91?.032:.025;
      points[i+1]=y+(cy+dy/r*radius-y)*blend;
      points[i+2]=z+(cz+dz/r*radius-z)*blend;
      if(normal){const n=new THREE.Vector3(-.255*dy+.061*dz,dy,dz).normalize();normal[i]=n.x;normal[i+1]=n.y;normal[i+2]=n.z;}
      straightened++;
    }
    const uv=primitive.getAttribute('TEXCOORD_0');
    // Source uses tiled UDIM-style offsets with one independent texture per material.
    const texcoords=uv.getArray();for(let i=0;i<texcoords.length;i+=2)texcoords[i]-=Math.floor(texcoords[i]);
  }
  scene.addChild(doc.createNode(node.getName()).setMesh(mesh));
}
for(const n of oldNodes)n.dispose();for(const s of oldScenes)s.dispose();root.setDefaultScene(scene);
await doc.transform(dedup(),prune(),simplify({simplifier:MeshoptSimplifier,ratio:.54,error:.0006}),prune());
const details=addExteriorDetails(doc,scene);
await doc.transform(dedup(),prune());
root.setExtras({subject:'BMP-2 photogrammetry',sourceUid:'fe516c430c3849fd995c9c8b89d587d1',sourceAuthor:'pervonharke',license:'CC-BY-4.0',realScan:true,detailRefinement:true,trackLinksPerSide:details.trackLinksPerSide,refinedHousings:details.refinedHousings});
await io.write('public/models/bmp2-refined.glb',doc);
const report={sourceBounds:bounds,scale,removedFloorTriangles:removed,removedHousingTriangles,...details,straightenedBarrelVertices:straightened,bounds:getBounds(scene),triangles:root.listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((a,p)=>a+p.getIndices().getCount()/3,0),0),materials:root.listMaterials().length,textures:root.listTextures().map(t=>({size:t.getSize(),bytes:t.getImage().byteLength}))};
await writeFile('evidence/bvp-detail-pass/intake.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
