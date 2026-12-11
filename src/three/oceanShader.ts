import * as THREE from 'three';

export function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWaveHeight: { value: 1.0 },
      uWindDir: { value: new THREE.Vector2(0.65, 0.76) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1d6) },
      uSkyColor: { value: new THREE.Color(0x4b79a1) },
      uDeepColor: { value: new THREE.Color(0x04192b) },
      uShallowColor: { value: new THREE.Color(0x0b4c6b) },
      uFogColor: { value: new THREE.Color(0x8bb0cc) },
      uFogDensity: { value: 0.00022 },
      uShipPos: { value: new THREE.Vector3(0, 0, 0) },
      uShipHeadingRad: { value: 0 },
      uShipSpeedKnots: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform vec2 uWindDir;

      varying vec3 vWorldPos;
      varying vec3 vVertexNormal;
      varying float vWaveHeightNorm;

      // Gerstner wave helper: returns vec3(dispX, dispY, dispZ) and accumulates partial derivatives
      vec3 gerstnerWave(
        vec2 pos,
        vec2 dir,
        float steepness,
        float wavelength,
        float speedScale,
        inout vec3 tangent,
        inout vec3 binormal
      ) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.81 / k) * speedScale;
        vec2 d = normalize(dir);
        float f = k * (dot(d, pos) - c * uTime);
        float a = steepness / k;

        float cosF = cos(f);
        float sinF = sin(f);

        tangent += vec3(
          -d.x * d.x * (steepness * sinF),
          d.x * (steepness * cosF),
          -d.x * d.y * (steepness * sinF)
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sinF),
          d.y * (steepness * cosF),
          -d.y * d.y * (steepness * sinF)
        );

        return vec3(
          d.x * (a * cosF),
          a * sinF,
          d.y * (a * cosF)
        );
      }

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        // worldPos already includes oceanMesh.position == ownShip.(x, 0, z)
        vec2 p = worldPos.xz;

        // Attenuate vertical displacement gently beyond 900m to prevent distant horizon aliasing
        float distFromShip = length(position.xz);
        float distFade = 1.0 - smoothstep(700.0, 4200.0, distFromShip);
        float amp = clamp(uWaveHeight, 0.15, 4.5) * distFade;

        vec2 wDir = normalize(uWindDir);
        vec2 cross1 = normalize(vec2(wDir.x * 0.86 - wDir.y * 0.50, wDir.x * 0.50 + wDir.y * 0.86));
        vec2 cross2 = normalize(vec2(wDir.x * 0.82 + wDir.y * 0.57, -wDir.x * 0.57 + wDir.y * 0.82));
        vec2 swellDir = normalize(vec2(-wDir.y * 0.4 + wDir.x * 0.91, wDir.x * 0.4 + wDir.y * 0.91));

        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 disp = vec3(0.0);

        // 5 layered directional Gerstner swells & sea chop
        float sScale = clamp(amp * 0.24, 0.05, 0.42);
        disp += gerstnerWave(p, wDir,      sScale * 0.48, 86.0, 0.85, tangent, binormal);
        disp += gerstnerWave(p, swellDir,  sScale * 0.36, 52.0, 0.95, tangent, binormal);
        disp += gerstnerWave(p, cross1,    sScale * 0.28, 31.0, 1.05, tangent, binormal);
        disp += gerstnerWave(p, cross2,    sScale * 0.20, 17.5, 1.18, tangent, binormal);
        disp += gerstnerWave(p, -wDir * 0.35 + cross1 * 0.93, sScale * 0.14, 9.5, 1.25, tangent, binormal);

        // Scale vertical height cleanly to requested sea state
        disp.y *= mix(0.35, 1.12, clamp(uWaveHeight / 2.2, 0.0, 1.0));
        worldPos.xyz += disp;

        vVertexNormal = normalize(cross(binormal, tangent));
        vWorldPos = worldPos.xyz;
        vWaveHeightNorm = clamp((disp.y / max(0.35, uWaveHeight * 0.85)) * 0.5 + 0.5, 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform vec2 uWindDir;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uShipPos;
      uniform float uShipHeadingRad;
      uniform float uShipSpeedKnots;

      varying vec3 vWorldPos;
      varying vec3 vVertexNormal;
      varying float vWaveHeightNorm;

      // Fast 2D hash & value noise for organic sea-foam and micro-ripples
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbmFoam(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.07;
          a *= 0.5;
        }
        return v;
      }

      // Multi-octave procedural capillary wave normal detail
      vec3 computeRippleNormal(vec2 xz, float dist) {
        float detailFade = 1.0 - smoothstep(120.0, 1800.0, dist);
        if (detailFade <= 0.01) return vec3(0.0, 1.0, 0.0);

        vec2 w = normalize(uWindDir);
        vec2 p1 = xz * 0.42 + w * uTime * 1.15;
        vec2 p2 = vec2(xz.x * 0.72 - xz.y * 0.55, xz.x * 0.55 + xz.y * 0.72) * 0.95 - w * uTime * 1.55;
        vec2 p3 = xz * 2.35 + vec2(-w.y, w.x) * uTime * 2.1;
        vec2 p4 = xz * 5.2 - w * uTime * 2.8;

        float nx = 0.0;
        float nz = 0.0;

        nx += cos(p1.x * 1.9 + sin(p1.y * 1.3)) * 0.085;
        nz += cos(p1.y * 1.7 + sin(p1.x * 1.2)) * 0.085;

        nx += sin(p2.x * 2.6 + p2.y * 1.1) * 0.055;
        nz += cos(p2.y * 2.4 - p2.x * 1.4) * 0.055;

        float n3 = (noise2D(p3) - 0.5) * 0.11;
        float n4 = (noise2D(p4) - 0.5) * 0.06;
        nx += n3 + n4;
        nz += (noise2D(p3 + vec2(3.7, 1.9)) - 0.5) * 0.11 + n4;

        float chopScale = (0.55 + clamp(uWaveHeight, 0.2, 3.5) * 0.25) * detailFade;
        return normalize(vec3(-nx * chopScale, 1.0, -nz * chopScale));
      }

      void main() {
        vec3 viewVec = cameraPosition - vWorldPos;
        float dist = length(viewVec);
        vec3 V = viewVec / max(dist, 0.001);
        vec3 L = normalize(uSunDir);

        // Combine vertex Gerstner normal + multi-octave fragment capillary normal
        vec3 rippleN = computeRippleNormal(vWorldPos.xz, dist);
        vec3 N = normalize(vec3(
          vVertexNormal.x + rippleN.x * 0.85,
          vVertexNormal.y,
          vVertexNormal.z + rippleN.z * 0.85
        ));

        // Physically grounded Fresnel (water IOR = 1.333 -> F0 ~ 0.02)
        float NdotV = max(dot(N, V), 0.001);
        float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
        fresnel = clamp(fresnel * 0.92, 0.02, 0.94);

        // Sky dome reflection gradient (horizon haze -> upper sky zenith)
        vec3 R = reflect(-V, N);
        float skyElev = clamp(R.y, 0.0, 1.0);
        vec3 zenithSky = uSkyColor * 0.72;
        vec3 horizonSky = mix(uSkyColor, uFogColor, 0.65);
        vec3 skyReflection = mix(horizonSky, zenithSky, pow(skyElev, 0.52));

        // Subsurface scattering (translucent teal-turquoise glow through thin wave crests)
        vec3 sssDir = normalize(L + N * 0.45);
        float sssGlow = pow(clamp(dot(V, -sssDir), 0.0, 1.0), 3.0) * vWaveHeightNorm;
        float sunHeightFactor = clamp(L.y * 2.5 + 0.2, 0.15, 1.0);
        vec3 sssColor = uShallowColor * 1.45 * sunHeightFactor * sssGlow * 0.55;

        // Deep-to-shallow water body absorption
        float NdotL = max(dot(N, L), 0.0);
        vec3 waterBody = mix(uDeepColor, uShallowColor, vWaveHeightNorm * 0.52 + 0.12);
        waterBody = waterBody * (0.42 + 0.58 * NdotL) + sssColor;

        vec3 col = mix(waterBody, skyReflection, fresnel);

        // Sun glitter trail (dual-lobe specular reflection)
        vec3 H = normalize(L + V);
        float NdotH = max(dot(N, H), 0.0);
        float glintSharp = pow(NdotH, 420.0) * 3.4;
        float glintMid = pow(NdotH, 72.0) * 0.52;
        float glintBroad = pow(NdotH, 14.0) * 0.10;
        col += uSunColor * (glintSharp + glintMid + glintBroad) * sunHeightFactor;

        // Sea-state whitecaps with lacy FBM noise
        float foamNoise = fbmFoam(vWorldPos.xz * 0.16 + uWindDir * uTime * 0.35);
        float crestTrigger = smoothstep(0.60, 0.92, vWaveHeightNorm) * smoothstep(0.75, 2.8, uWaveHeight);
        float whitecap = smoothstep(0.42, 0.78, foamNoise + crestTrigger * 0.55) * crestTrigger;

        // Own-ship Kelvin Bow & Stern Propeller Wake
        vec2 rel = vWorldPos.xz - uShipPos.xz;
        float cosH = cos(uShipHeadingRad);
        float sinH = sin(uShipHeadingRad);
        // Ship-local frame: -Z is forward (bow at -166m, bridge at 0, stern ~ +15m), +X is starboard
        float sx = rel.x * cosH + rel.y * sinH;
        float sz = -rel.x * sinH + rel.y * cosH;

        float speedRatio = clamp(abs(uShipSpeedKnots) / 14.0, 0.0, 1.2);
        float wakeFoam = 0.0;
        if (speedRatio > 0.04 && sz > -176.0 && sz < 420.0 && abs(sx) < 165.0) {
          float wakeNoise = fbmFoam(vec2(sx * 0.32, sz * 0.14 - uTime * 2.2));
          // Bow stem & shoulder wave starting at z = -168
          float bowDistZ = sz + 168.0;
          if (bowDistZ > 0.0) {
            float kelvinArm = abs(abs(sx) - (10.5 + bowDistZ * 0.33));
            float armMask = exp(-kelvinArm * 0.32) * exp(-bowDistZ * 0.0055);
            wakeFoam = max(wakeFoam, armMask * (0.45 + 0.65 * wakeNoise) * speedRatio);
          }
          // Hull waterline rubbing wash along beams (sx ~ ±13.2)
          if (sz > -148.0 && sz < 16.0) {
            float beamWash = exp(-abs(abs(sx) - 13.4) * 0.55);
            wakeFoam = max(wakeFoam, beamWash * 0.55 * wakeNoise * speedRatio);
          }
          // Turbulent stern propeller wash trailing astern (sz > 12)
          if (sz > 10.0) {
            float sternZ = sz - 10.0;
            float propWidth = 6.5 + sternZ * 0.075;
            float sternMask = exp(-pow(sx / propWidth, 2.0)) * exp(-sternZ * 0.0075);
            wakeFoam = max(wakeFoam, sternMask * (0.5 + 0.6 * wakeNoise) * clamp(speedRatio * 1.15, 0.0, 1.0));
          }
        }

        // Crisp foam color dimmed appropriately at night/dusk
        float ambientLit = clamp(dot(uSunColor, vec3(0.3, 0.5, 0.2)) * sunHeightFactor + 0.35, 0.18, 1.0);
        vec3 foamColor = mix(uFogColor * 0.55, vec3(0.92, 0.96, 0.99), ambientLit);
        float totalFoam = clamp(whitecap * 0.72 + wakeFoam * 0.78, 0.0, 0.88);
        col = mix(col, foamColor, totalFoam);

        // Exponential squared horizon fog matching Three.js FogExp2
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
