import type * as THREE from "three";

/** 1 while the realistic mode is on. */
export const real = { value: 0 };

interface Surface {
  /** Marks per centimetre, how much they darken, and how much they stand up. */
  grain: number; stain: number; bump: number;
  /** Stretches the grain along x, for timber. */
  stretch?: number;
  /** Deepens the colour, which the simple look keeps bright. */
  tone: number;
  roughness?: number; metalness?: number;
}
const SURFACES = {
  paint: { tone: 0.8, grain: 2.2, stain: 0.26, bump: 0.01, roughness: 0.8 },
  body: { tone: 0.92, grain: 1.4, stain: 0.2, bump: 0, roughness: 0.36 },
  rail: { tone: 0.7, grain: 1.5, stain: 0.5, bump: 0, roughness: 0.32, metalness: 0.85 },
  ballast: { tone: 0.62, grain: 5.5, stain: 0.95, bump: 0.16 },
  ground: { tone: 0.5, grain: 2.6, stain: 0.85, bump: 0.14 },
  stone: { tone: 0.8, grain: 1.6, stain: 0.5, bump: 0.05 },
  timber: { tone: 0.62, grain: 1.1, stain: 0.55, bump: 0.02, stretch: 9 },
} satisfies Record<string, Surface>;

const NOISE = /* glsl */ `
uniform float uReal; varying vec3 vGrain;
float hash31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float lump(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** Gives a material a realistic side, which stays hidden until the mode is on. */
export function surface<M extends THREE.MeshStandardMaterial>(material: M, kind: keyof typeof SURFACES): M {
  const s: Surface = SURFACES[kind];
  material.userData.plain = { roughness: material.roughness, metalness: material.metalness };
  material.userData.real = { roughness: s.roughness ?? material.roughness, metalness: s.metalness ?? 0 };
  material.customProgramCacheKey = () => `surface-${kind}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uReal = real;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrain;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvGrain = position${s.stretch ? ` * vec3(1. / ${s.stretch.toFixed(1)}, 1., 1.)` : ""};\n#ifdef USE_INSTANCING\nvGrain += instanceMatrix[3].xyz;\n#endif`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 grainAt = vGrain * ${s.grain.toFixed(2)};
        // Marks too small for the screen fade into their average, so nothing sparkles in the distance.
        float clearly = uReal * (1. - smoothstep(.35, 1.1, length(fwidth(grainAt)))), broadly = uReal * (1. - smoothstep(.35, 1.1, length(fwidth(grainAt)) * .12));
        float fine = mix(.5, lump(grainAt) * .65 + lump(grainAt * 2.3) * .35, clearly), broad = mix(.5, lump(grainAt * .12), broadly);
        diffuseColor.rgb *= mix(1., ${s.tone.toFixed(2)}, uReal);
        diffuseColor.rgb *= 1. + uReal * ${s.stain.toFixed(2)} * ((fine - .5) * 1.5 + (broad - .5) * .7);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if (clearly > .01 && ${s.bump.toFixed(3)} > 0.) {
          float raised = fine * ${s.bump.toFixed(3)} * clearly;
          vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition), r1 = cross(alongY, normal), r2 = cross(normal, alongX);
          float area = dot(alongX, r1);
          normal = normalize(abs(area) * normal - sign(area) * (dFdx(raised) * r1 + dFdy(raised) * r2));
        }`);
  };
  return material;
}
