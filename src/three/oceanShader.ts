import * as THREE from 'three';

export function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWaveHeight: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1d6) },
      uSkyColor: { value: new THREE.Color(0x4b79a1) },
      uDeepColor: { value: new THREE.Color(0x061c2e) },
      uShallowColor: { value: new THREE.Color(0x0d4363) },
      uFogColor: { value: new THREE.Color(0x8bb0cc) },
      uFogDensity: { value: 0.00022 },
      uShipPos: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform vec3 uShipPos;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWaveCrest;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        // Offset world sampling by ship world position so waves scroll naturally as ship moves
        vec2 p = worldPos.xz + uShipPos.xz;

        float amp = clamp(uWaveHeight, 0.15, 4.5);
        float w1 = sin(p.x * 0.045 + p.y * 0.028 + uTime * 1.35) * 0.48 * amp;
        float w2 = sin(p.x * -0.022 + p.y * 0.061 + uTime * 1.85) * 0.28 * amp;
        float w3 = cos(p.x * 0.11 - p.y * 0.09 + uTime * 2.4) * 0.14 * amp;

        float h = w1 + w2 + w3;
        worldPos.y += h;

        // Analytical surface derivatives for crisp wave speculars
        float dx = cos(p.x * 0.045 + p.y * 0.028 + uTime * 1.35) * 0.045 * 0.48 * amp
                 + cos(p.x * -0.022 + p.y * 0.061 + uTime * 1.85) * -0.022 * 0.28 * amp
                 - sin(p.x * 0.11 - p.y * 0.09 + uTime * 2.4) * 0.11 * 0.14 * amp;
        float dz = cos(p.x * 0.045 + p.y * 0.028 + uTime * 1.35) * 0.028 * 0.48 * amp
                 + cos(p.x * -0.022 + p.y * 0.061 + uTime * 1.85) * 0.061 * 0.28 * amp
                 + sin(p.x * 0.11 - p.y * 0.09 + uTime * 2.4) * 0.09 * 0.14 * amp;

        vNormal = normalize(vec3(-dx, 1.0, -dz));
        vWorldPos = worldPos.xyz;
        vWaveCrest = smoothstep(0.35 * amp, 0.85 * amp, h);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uWaveHeight;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWaveCrest;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Fresnel Schlick approximation
        float cosTheta = max(dot(N, V), 0.0);
        float fresnel = 0.03 + 0.97 * pow(1.0 - cosTheta, 4.2);

        vec3 waterBase = mix(uDeepColor, uShallowColor, clamp(vWaveCrest * 0.7 + 0.2, 0.0, 1.0));
        vec3 reflectedSky = mix(waterBase, uSkyColor, fresnel * 0.82);

        // Diffuse sun glow & sharp sun glint
        float NdotL = max(dot(N, L), 0.0);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 160.0) * 1.6;
        float broadSpec = pow(max(dot(N, H), 0.0), 22.0) * 0.18;

        vec3 col = reflectedSky * (0.45 + 0.55 * NdotL) + uSunColor * (spec + broadSpec);

        // Whitecap foam in higher sea states
        float foamMask = vWaveCrest * smoothstep(1.2, 3.2, uWaveHeight);
        col = mix(col, vec3(0.88, 0.93, 0.97), foamMask * 0.45);

        // Exponential squared fog matching Three.js FogExp2
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
