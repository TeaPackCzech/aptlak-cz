import * as THREE from "three/webgpu";
import { color, float, mix, positionLocal, smoothstep, uniform, uv, texture, triplanarTexture, vec2, vec3, vec4, dot, output } from "three/tsl";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createSurfaceNoise } from "./surface-noise.mjs";
import { processState, clamp } from "./process.mjs";
import { prepareBodyDamage, applyBodyRepair } from "./body-restoration.mjs";
export async function createScene(canvas) {
	const started = performance.now();
	const mark = (stage) => { canvas.dataset.loadingStage = stage; canvas.dataset.loadingMs = String(Math.round(performance.now() - started)); };
	mark("renderer");
	const compact = () => window.innerWidth <= 900;
	const query = new URLSearchParams(location.search);
	const forceWebGL = query.get("renderer") === "webgl" || !navigator.gpu;
	const renderer = new THREE.WebGPURenderer({
		canvas,
		alpha: true,
		antialias: true,
		forceWebGL
	});
	renderer.setClearColor(0, 0);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.03;
	await renderer.init();
	mark("environment");
	renderer.info.autoReset = false;
	const scene = new THREE.Scene();
	const environmentScene = new RoomEnvironment();
	const pmrem = new THREE.PMREMGenerator(renderer);
	const environment = pmrem.fromScene(environmentScene, .02);
	scene.environment = environment.texture;
	scene.environmentIntensity = .5;
	const hemi = new THREE.HemisphereLight(16777215, 8558257, .7);
	scene.add(hemi);
	const key = new THREE.DirectionalLight(16775147, 1.8);
	key.position.set(-3, 7, 6);
	scene.add(key);
	const fill = new THREE.DirectionalLight(13032703, .6);
	fill.position.set(5, 4, -4);
	scene.add(fill);
	const camera = new THREE.PerspectiveCamera(31, 1, .1, 100);
	mark("model");
	const [gltf, rustTexture] = await Promise.all([
		new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/bmp2-refined.glb`),
		new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/rust-oxide-v2.webp`)
	]);
	rustTexture.colorSpace = THREE.SRGBColorSpace;
	rustTexture.wrapS = rustTexture.wrapT = THREE.RepeatWrapping;
	rustTexture.anisotropy = compact() ? 4 : 8;
	rustTexture.needsUpdate = true;
	mark("materials");
	gltf.scene.updateMatrixWorld(true);
	const originalBox = new THREE.Box3().setFromObject(gltf.scene);
	const originalSize = originalBox.getSize(new THREE.Vector3());
	const center = originalBox.getCenter(new THREE.Vector3());
	const scale = 6.2 / Math.max(originalSize.x, originalSize.z);
	const normalize = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-center.x, -originalBox.min.y, -center.z));
	const rotate = new THREE.Matrix4().makeRotationY(originalSize.z > originalSize.x ? Math.PI / 2 : 0);
	normalize.premultiply(rotate);
	const modelBox = originalBox.clone().applyMatrix4(normalize);
	const modelSize = modelBox.getSize(new THREE.Vector3());
	const scanMin = modelBox.min.x - .3, scanLength = modelSize.x + .6;
	const subject = new THREE.Group();
	scene.add(subject);
	const uBlast = uniform(0), uRepair = uniform(0), uPaint = uniform(0), uSheen = uniform(0);
	const surfaceNoise = createSurfaceNoise();
	const surfaceUV = vec2(positionLocal.x.add(positionLocal.y.mul(.43)), positionLocal.z.add(positionLocal.y.mul(.77)));
	const noiseSample = texture(surfaceNoise, surfaceUV.mul(.40));
	// Three orthogonal projections prevent texture stretching on the roof, turret
	// and vertical guards. The same grain size is used across the entire vehicle.
	const rustSample = triplanarTexture(texture(rustTexture), null, null, float(.95));
	const materials = [];
	const decals = [];
	const deformable = [];
	// TSL graph boundaries are intentionally erased to avoid recursive generic expansion in TS 7.
	const moveMask = (value) => smoothstep(positionLocal.x.sub(.2), positionLocal.x.add(.2), value.mul(scanLength).add(scanMin));
	const blastMask = moveMask(uBlast), paintMask = moveMask(uPaint), repairMask = moveMask(uRepair);
	gltf.scene.traverse((object) => {
		if (!(object instanceof THREE.Mesh)) return;
		const source = object.material;
		const geometry = object.geometry.clone();
		const pos = geometry.getAttribute("position");
		const positions = new Float32Array(pos.count * 3);
		for (let i = 0; i < pos.count; i++) {
			positions[i * 3] = pos.getX(i);
			positions[i * 3 + 1] = pos.getY(i);
			positions[i * 3 + 2] = pos.getZ(i);
		}
		geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
		const normals = geometry.getAttribute("normal");
		if (normals) {
			const array = new Float32Array(normals.count * 3);
			for (let i = 0; i < normals.count; i++) {
				array[i * 3] = normals.getX(i);
				array[i * 3 + 1] = normals.getY(i);
				array[i * 3 + 2] = normals.getZ(i);
			}
			geometry.setAttribute("normal", new THREE.BufferAttribute(array, 3));
		}
		geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalize, object.matrixWorld));
		geometry.computeBoundingBox();
		geometry.computeBoundingSphere();
		const name = source.name;
		const isBody = Boolean(source.map);
		const isPaintable = Boolean(source.map) || name === "DETAIL_PAINT";
		if(source.map) { source.map.anisotropy = compact() ? 4 : 8; source.map.needsUpdate = true; }
		const isDecal = false;
		let material;
		if (isPaintable) {
			const mat = new THREE.MeshPhysicalNodeMaterial();
			const photo = source.map ? texture(source.map) : vec4(color("#75838a"), 1);
			const luminance = dot(photo.rgb, vec3(.2126, .7152, .0722));
			const detail = source.map ? luminance.mul(2.7).add(.035).clamp(.035, 1.6) : float(.78);
			const wheelFace = smoothstep(.20, .30, positionLocal.y).mul(float(1).sub(smoothstep(.66, .77, positionLocal.y))).mul(smoothstep(1.08, 1.23, positionLocal.z.abs())).mul(smoothstep(.09, .18, luminance));
			const surface = smoothstep(.68, .98, positionLocal.y).mul(smoothstep(.018, .055, luminance)).max(wheelFace);
			const blast = blastMask.mul(surface), paint = paintMask.mul(surface);
			const grain = noiseSample.g.sub(.5);
			// Dry, fine-grained oxide albedo; the scan supplies restrained form shading.
			// No directional noise or orange/black streaks are mixed into the new map.
			const rustCoverage = surface.mul(.98);
			const rustShading = luminance.mul(1.55).add(.24).clamp(.22, 1.08);
			const rustColor = rustSample.rgb.mul(rustShading);
			const weatheredColor = mix(photo.rgb, rustColor, rustCoverage);
			const oldColor = mix(weatheredColor, photo.rgb, blastMask);
			const bareColor = color("#78858e").mul(detail).add(grain.mul(.009));
			const panelHeight = float(1).sub(smoothstep(.16,.31,positionLocal.y.sub(1.05).abs()));
			const patch = panelHeight.mul(smoothstep(.97,1.20,positionLocal.z.abs())).mul(repairMask);
			const repairedColor = mix(bareColor, color("#89949b").mul(detail), patch.mul(.35));
			const finalColor = color("#596443").mul(detail);
			mat.colorNode = mix(mix(oldColor, repairedColor, blast), finalColor, paint);
			// Bare steel reflects the environment without the pale emissive wash.
			mat.emissiveNode = mat.colorNode.mul(mix(mix(float(.08), float(.015), blast), float(.08), paint));
			// The scan already contains photographic lighting. Preserve it until the surface is treated.
			mat.outputNode = source.map ? mix(vec4(oldColor, 1), output, blast) : output;
			mat.toneMapped = !source.map;
			mat.roughnessNode = mix(mix(float(.91), float(.48).add(grain.mul(.06)), blast), float(.59).sub(uSheen.mul(.12)), paint);
			mat.metalnessNode = mix(mix(float(.02), float(.82), blast), float(.08), paint);
			mat.clearcoatNode = paint.mul(.10);
			mat.clearcoatRoughness = .42;
			mat.side = THREE.DoubleSide;
			material = mat;
			if (isBody) {
				deformable.push(prepareBodyDamage(geometry));
			}
		} else {
			const mat = new THREE.MeshStandardMaterial();
			mat.copy(source);
			mat.side = THREE.FrontSide;
			material = mat;
		}
		if (query.get("asset") === "raw" && source.map) material = new THREE.MeshBasicMaterial({ map: source.map, side: THREE.DoubleSide, toneMapped: false });
		material.name = `${name}_APTLAK_V3_RUNTIME`;
		const mesh = new THREE.Mesh(geometry, material);
		mesh.name = object.name;
		subject.add(mesh);
		materials.push(material);
		if (isDecal) decals.push(mesh);
	});
	// Soft contact shadow rendered in the same 3D scene, with no costly real-time shadow pass.
	const shadowMat = new THREE.MeshBasicNodeMaterial({
		transparent: true,
		depthWrite: false
	});
	const radius = uv().sub(.5).length().mul(2);
	shadowMat.colorNode = color("#587498");
	shadowMat.opacityNode = float(1).sub(smoothstep(.05, 1, radius)).pow(2).mul(.24);
	const shadow = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 6.8), shadowMat);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = -.045;
	scene.add(shadow);
	// Localized visible process sweep; real thin geometry and particles, bounded to the surface.
	const beamMat = new THREE.MeshBasicMaterial({
		color: 7314404,
		transparent: true,
		opacity: 0,
		depthWrite: false
	});
	const beam = new THREE.Mesh(new THREE.PlaneGeometry(.045, originalSize.y * scale * .86), beamMat);
	beam.position.z = modelBox.max.z + .035;
	beam.position.y = originalSize.y * scale * .5;
	subject.add(beam);
	const particleCount = compact() ? 90 : 180;
	const particleGeometry = new THREE.BufferGeometry();
	const particlePositions = new Float32Array(particleCount * 3);
	const seed = new Float32Array(particleCount * 3);
	for (let i = 0; i < seed.length; i++) seed[i] = Math.sin(i * 127.1 + 8.13) * 43758.5453 % 1;
	particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
	const particleMat = new THREE.PointsMaterial({
		color: 10070460,
		size: .026,
		transparent: true,
		opacity: 0,
		depthWrite: false,
		sizeAttenuation: true
	});
	const particles = new THREE.Points(particleGeometry, particleMat);
	particles.frustumCulled = false;
	subject.add(particles);
	const height = modelSize.y;
	let lastDent = -1, currentRatio = 1, visibleFrames = 0, accumulatedMs = 0, lastFrame = performance.now();
	const baseView = new THREE.Vector3();
	const target = new THREE.Vector3(0, height * .48, 0);
	function resize() {
		const width = canvas.clientWidth, height = canvas.clientHeight;
		if (!width || !height) return;
		currentRatio = Math.min(devicePixelRatio || 1, compact() ? 1.65 : 1.8);
		renderer.setPixelRatio(currentRatio);
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
	}
	resize();
	function update(progress, hero, time, reduced) {
		const state = processState(hero ? 0 : progress);
		uBlast.value = state.blast;
		uRepair.value = state.repair;
		uPaint.value = state.paint;
		uSheen.value = state.finish;
		const dent = 1 - state.repair;
		if (Math.abs(dent - lastDent) > .008 || (dent === 0 || dent === 1) && dent !== lastDent) {
			for (const part of deformable) applyBodyRepair(part, state.repair, scanMin, scanLength);
			lastDent = dent;
		}
		for (const decal of decals) decal.visible = state.blast < .18;
		const yaw = query.has("inspect") ? 0 : hero ? -.12 : reduced ? -.12 : -.12 + Math.sin(state.progress * Math.PI / 4) * .21;
		subject.rotation.y = yaw;
		const baseDistance = compact() ? 13.0 : 12.4;
		const aspectCompensation = camera.aspect < 1.1 ? 1.1 / camera.aspect : 1;
		const dist = baseDistance * Math.max(1, aspectCompensation * .87);
		baseView.set(dist * .48, height * .48 + dist * .27, dist * .78);
		if (query.get("inspect") === "top") { baseView.set(0, height * .48 + 10, .001); camera.up.set(0, 0, -1); }
		if (query.get("inspect") === "side") baseView.set(0, height * .48, 12);
		camera.position.copy(baseView);
		camera.lookAt(target);
		// Fit the actual vehicle bounds, including the aerial, including camera angle, inside its own canvas.
		// This avoids clipping when a tablet uses a tall, narrow viewport.
		for (let fit = 0; fit < 2; fit++) {
			camera.updateMatrixWorld();
			let ratio = 1;
			for (const x of [modelBox.min.x, modelBox.max.x]) for (const y of [modelBox.min.y, modelBox.max.y]) for (const z of [modelBox.min.z, modelBox.max.z]) {
				const corner = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).project(camera);
				ratio = Math.max(ratio, Math.abs(corner.x) / .86, Math.abs(corner.y) / .82);
			}
			if (ratio <= 1) break;
			camera.position.sub(target).multiplyScalar(ratio * 1.015).add(target);
			camera.lookAt(target);
		}
		const sweepingBlast = state.blast > .03 && state.blast < .98;
		const sweepingPaint = state.paint > .03 && state.paint < .98;
		const sweepingRepair = state.repair > .03 && state.repair < .98;
		const scan = sweepingPaint ? state.paint : sweepingRepair ? state.repair : state.blast;
		beam.position.x = scanMin + scan * scanLength;
		beamMat.opacity = !reduced && (sweepingBlast || sweepingPaint || sweepingRepair) ? .45 : 0;
		beamMat.color.set(sweepingPaint ? "#93a875" : "#a8c4d4");
		particles.visible = !reduced && (sweepingBlast || sweepingPaint);
		if (particles.visible) {
			particleMat.opacity = sweepingPaint ? .32 : .55;
			particleMat.color.set(sweepingPaint ? "#869762" : "#98a8b9");
			for (let i = 0; i < particleCount; i++) {
				const a = Math.abs(seed[i * 3]), b = Math.abs(seed[i * 3 + 1]), c = Math.abs(seed[i * 3 + 2]);
				const t = (time * .6 + a) % 1;
				particlePositions[i * 3] = beam.position.x + (b - .5) * .25 + t * .3;
				particlePositions[i * 3 + 1] = .22 + c * height * .87 - t * .15;
				particlePositions[i * 3 + 2] = beam.position.z + t * .5;
			}
			particleGeometry.getAttribute("position").needsUpdate = true;
		}
		const now = performance.now();
		const delta = now - lastFrame;
		lastFrame = now;
		if (delta < 200) {
			accumulatedMs += delta;
			visibleFrames++;
		}
		if (visibleFrames > 150 && accumulatedMs / visibleFrames > 35 && currentRatio > 1) {
			currentRatio = Math.max(1, currentRatio - .2);
			renderer.setPixelRatio(currentRatio);
			visibleFrames = 0;
			accumulatedMs = 0;
		}
	}
	update(0, true, 0, false);
	mark("compiling");
	await renderer.compileAsync(scene, camera);
	mark("ready");
	renderer.render(scene, camera);
	return {
		update,
		resize,
		render: () => {
			renderer.info.reset();
			renderer.render(scene, camera);
		},
		stats: () => ({
			backend: renderer.backend.isWebGPUBackend ? "webgpu" : "webgl",
			draws: renderer.info.render.drawCalls,
			triangles: renderer.info.render.triangles,
			pixelRatio: renderer.getPixelRatio(),
			geometries: renderer.info.memory.geometries,
			frames: visibleFrames,
			averageFrameMs: visibleFrames ? accumulatedMs / visibleFrames : null,
			subject: "BMP-2 photogrammetry",
			initializationMs: Number(canvas.dataset.loadingMs),
			originalDimensions: originalSize.toArray(),
			normalizedBounds: { min: modelBox.min.toArray(), max: modelBox.max.toArray() },
			materialState: { blast: uBlast.value, repair: uRepair.value, paint: uPaint.value, finish: uSheen.value },
			repairPanels: deformable.length,
			damageVertices: deformable.reduce((sum, part) => sum + part.affected.length, 0),
			maxDamageDisplacement: Math.max(...deformable.map(part => part.maxDisplacement)),
			normalizedScale: scale
		}),
		dispose: () => {
			subject.traverse((o) => {
				if (o instanceof THREE.Mesh) o.geometry.dispose();
			});
			materials.forEach((m) => m.dispose());
			surfaceNoise.dispose();
			rustTexture.dispose();
			shadow.geometry.dispose();
			shadowMat.dispose();
			particleGeometry.dispose();
			particleMat.dispose();
			environment.dispose();
			environmentScene.dispose();
			pmrem.dispose();
			renderer.dispose();
		}
	};
}
