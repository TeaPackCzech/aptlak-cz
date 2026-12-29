import * as THREE from 'three/webgpu';

// A small repeatable material field, computed once on CPU. Sampling this texture
// avoids compiling several expensive procedural-noise graphs on mobile GPUs.
export function createSurfaceNoise() {
  const size = 256, data = new Uint8Array(size * size * 4);
  const hash = (x, y) => {
    let n = Math.imul(x + 31, 374761393) ^ Math.imul(y + 17, 668265263);
    n = Math.imul(n ^ n >>> 13, 1274126177);
    return ((n ^ n >>> 16) >>> 0) / 4294967295;
  };
  function noise(x, y, cells) {
    x *= cells; y *= cells;
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u = u*u*(3-2*u); v = v*v*(3-2*v);
    const a=hash(ix%cells,iy%cells), b=hash((ix+1)%cells,iy%cells);
    const c=hash(ix%cells,(iy+1)%cells), d=hash((ix+1)%cells,(iy+1)%cells);
    return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=x/size,v=y/size,i=(y*size+x)*4;
    data[i]=Math.round(255*(noise(u,v,12)*.50+noise(u,v,36)*.32+noise(u,v,96)*.18));
    data[i+1]=Math.round(255*noise(u,v,128));
    data[i+2]=Math.round(255*noise(u,v,4));
    data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}
