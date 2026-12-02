/**
 * Digital Matter Laboratory V5 — Adaptive WebGL2 Engine
 * Built directly on the approved V4 / RC-11 Verified Engine.
 *
 * Preserves ALL Engineering Guarantees:
 *   - Convergence, 100% material coverage, completion-driven sleep, no ghost skeleton,
 *     diagnostic independence, interruption safety, RC-11 buffer-binding hygiene, exact texelFetch.
 *
 * New in V5:
 *   - Rectangular & square adaptive geometry support (desktop, portrait, landscape: ivec2 u_texDims, u_gridDims).
 *   - Honest NEXT-transition snapshotting for fragImpulse & releaseVariation (Section 51).
 *   - Bounded, convergence-attenuated motion sensor gravity & inertia forces (strictly 0.0 at settlement).
 *   - Subtle event-driven tilt illumination sheen (zero continuous simulation loop when sleeping).
 *   - Localized touch-induced physical impulse (`triggerTouchImpulse`).
 *   - CRT distributed emergence (`startupMode: "crt"`, zero center pile-up) & bounded dissolution (`triggerDissolveToPoint`).
 *   - Page-visibility RAF suspension (`setHidden`).
 */
(function (root) {
  "use strict";

  var MAX_CAPACITY = 24000;
  var MAX_SUBSTEP = 0.016;

  var SIM_VS = `#version 300 es
  precision highp float;

  layout(location = 0) in vec2 a_pos;
  layout(location = 1) in vec2 a_vel;
  layout(location = 2) in vec2 a_target;
  layout(location = 3) in float a_mass;
  layout(location = 4) in vec2 a_state;

  out vec2 v_pos;
  out vec2 v_vel;
  out vec2 v_state;

  uniform float u_dt;
  uniform float u_time;
  uniform float u_energy;
  uniform float u_fragRadius;
  uniform vec2 u_origin;
  uniform float u_swirlDir;
  uniform vec2 u_pointer;
  uniform float u_pointerActive;
  uniform float u_releaseAll;
  uniform float u_dissolveMode;

  // V4 Approved Artistic Uniforms
  uniform float u_fragImpulse;
  uniform float u_turbulence;
  uniform float u_vortexStrength;
  uniform float u_flowScale;
  uniform float u_flowSpeed;
  uniform float u_targetAttraction;
  uniform float u_damping;
  uniform float u_momentum;
  uniform float u_releaseVariation;

  // V5 Bounded Physical Sensor, Touch Impulse & Magic 8-Ball Core Detail Uniforms
  uniform vec2 u_sensorForce;
  uniform float u_sensorActivity;
  uniform float u_sensorDetach;
  uniform vec2 u_touchPos;
  uniform float u_touchImpulse;
  uniform float u_detailMode;
  uniform float u_detailRadius;
  uniform float u_instability;

  vec2 curlField(vec2 p, float t) {
    vec2 q = (p - 0.5) * u_flowScale;
    float ts = t * u_flowSpeed;
    float dPsiDy = -1.7 * sin(q.x * 2.1 + ts * 0.9) * sin(q.y * 1.7 - ts * 0.65)
                   + 0.55 * 3.3 * cos((q.x + q.y) * 3.3 + ts * 1.15);
    float dPsiDx =  2.1 * cos(q.x * 2.1 + ts * 0.9) * cos(q.y * 1.7 - ts * 0.65)
                   + 0.55 * 3.3 * cos((q.x + q.y) * 3.3 + ts * 1.15);
    return vec2(dPsiDy, -dPsiDx);
  }

  float hashNoise(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec2 pos = a_pos;
    vec2 vel = a_vel;
    float pulse = 0.0;
    float stateFlag = a_state.y;
    float effMass = max(0.35, a_mass * u_momentum);

    // EXIT DISSOLUTION MODE: contract released material toward central CRT luminous point
    if (u_dissolveMode > 0.5) {
      if (stateFlag > 0.5 && stateFlag < 1.5) {
        stateFlag = 0.0;
        pulse = -1.0;
      } else if (stateFlag > 1.5) {
        stateFlag = 0.0;
      }
      vec2 toCenter = vec2(0.5) - pos;
      vec2 tang = vec2(-toCenter.y, toCenter.x);
      vec2 accD = toCenter * (24.0 / effMass) + tang * (4.5 * u_swirlDir) - vel * 5.2;
      vel += accD * u_dt;
      pos += vel * u_dt;
      v_pos = clamp(pos, vec2(0.01), vec2(0.99));
      v_vel = vel;
      v_state = vec2(pulse, 0.0);
      return;
    }

    // WAITING FOR OUTGOING FRAGMENTATION WAVEFRONT
    if (stateFlag > 1.5) {
      float dOrig = length(pos - u_origin);
      float jitter = (hashNoise(floor(pos * 128.0)) - 0.5) * u_releaseVariation;
      if (u_releaseAll > 0.5 || (dOrig + jitter) <= u_fragRadius) {
        stateFlag = 0.0;
        vec2 n = (pos - u_origin) / (dOrig + 0.03);
        vec2 dc = pos - vec2(0.5);
        vec2 tang = vec2(-dc.y, dc.x) / (length(dc) + 0.03);
        float j2 = 0.70 + 0.55 * abs(sin(float(gl_VertexID) * 0.37 + u_time * 5.3));
        float vortexSign = u_vortexStrength >= 0.0 ? u_swirlDir : -u_swirlDir;
        float vortexMix = 0.40 + 0.55 * abs(u_vortexStrength);
        vel = (n * 0.44 + tang * vortexMix * vortexSign) * (0.66 * u_fragImpulse * j2 / effMass);
      } else {
        v_pos = pos;
        v_vel = vec2(0.0);
        v_state = vec2(0.0, 2.0);
        return;
      }
    }

    // ALREADY CRYSTALLIZED
    if (stateFlag > 0.5 && stateFlag < 1.5) {
      // Touch impulse or active pointer detach (atomic -1.0 erasure prevents duplicate material!)
      if (u_touchImpulse > 0.05 && length(pos - u_touchPos) < 0.095) {
        stateFlag = 0.0;
        pulse = -1.0;
        vec2 td = pos - u_touchPos;
        vel = normalize(td + vec2(0.001, 0.0005)) * (0.28 * u_touchImpulse);
        v_pos = pos;
        v_vel = vel;
        v_state = vec2(pulse, stateFlag);
        return;
      }
      if (u_pointerActive > 0.5 && length(pos - u_pointer) < 0.075) {
        stateFlag = 0.0;
        pulse = -1.0;
        vec2 pd = pos - u_pointer;
        vel = normalize(pd + vec2(0.001, 0.0005)) * (0.30 * u_fragImpulse);
        v_pos = pos;
        v_vel = vel;
        v_state = vec2(pulse, stateFlag);
        return;
      }
      // Physical accelerometer / gyroscope detach wave (actual particle movement, not lighting-only!)
      if (u_sensorDetach > 0.05 && length(u_sensorForce) > 0.04) {
        float sNoise = hashNoise(floor(pos * 84.0) + vec2(floor(u_time * 4.0), 1.3));
        vec2 dcS = pos - vec2(0.5);
        vec2 tangS = vec2(-dcS.y, dcS.x) / (length(dcS) + 0.05);
        if (sNoise < clamp(u_sensorDetach * 0.58, 0.0, 0.62)) {
          stateFlag = 0.0;
          pulse = -1.0;
          vel = u_sensorForce * (0.36 + 0.34 * sNoise) + tangS * (0.09 * u_swirlDir);
          v_pos = pos;
          v_vel = vel;
          v_state = vec2(pulse, stateFlag);
          return;
        }
      }
      // Physical Cathedral manifestation instability: small localized fragments briefly slip out
      // of alignment and reconverge organically (pure particle physics, zero screen-space glitch!)
      if (u_instability > 0.05) {
        vec2 patchCell = floor(pos * 16.0);
        float patchWave = hashNoise(patchCell + vec2(floor(u_time * 5.8), 3.7));
        float pxPhase = hashNoise(floor(pos * 140.0) + vec2(floor(u_time * 9.0), 7.1));
        float extraOpen = u_instability > 0.85 ? (u_instability - 0.85) * 1.4 : 0.0;
        if (patchWave < (0.26 * u_instability + extraOpen) && pxPhase < (0.62 * u_instability + extraOpen)) {
          stateFlag = 0.0;
          pulse = -1.0;
          vec2 dcI = pos - vec2(0.5);
          vec2 tangI = vec2(-dcI.y, dcI.x) / (length(dcI) + 0.04);
          vec2 jVec = vec2(hashNoise(pos * 97.3 + u_time) - 0.5, hashNoise(pos * 131.7 - u_time) - 0.5);
          vel = jVec * (0.28 * u_instability) + tangI * (0.16 * u_swirlDir * u_instability);
          v_pos = pos;
          v_vel = vel;
          v_state = vec2(pulse, stateFlag);
          return;
        }
      }
      v_pos = a_target;
      v_vel = vec2(0.0);
      v_state = vec2(0.0, 1.0);
      return;
    }

    // FLUID DIGITAL MATTER -> CRYSTALLIZATION
    vec2 toTarget = a_target - pos;
    float dist = length(toTarget);

    vec2 flow = curlField(pos, u_time);
    float distFade = smoothstep(0.014, 0.145, dist);
    float curlAmp = u_energy * (u_detailMode > 0.5 ? 0.54 : 0.72) * u_turbulence * distFade;

    vec2 fromCenter = pos - vec2(0.5);
    float rCenter = length(fromCenter);
    vec2 orbTang = vec2(-fromCenter.y, fromCenter.x) / (rCenter + 0.04);
    vec2 vortexForce = orbTang * (u_vortexStrength * u_swirlDir * u_energy * (u_detailMode > 0.5 ? 0.88 : 1.15) * distFade);

    // V5 Sensor Gravity & Inertia: visibly pulls fluid particles along phone tilt & wrist motion,
    // attenuated cleanly by both activity decay and distance so reconvergence & sleep are guaranteed!
    float sensorGate = max(u_energy, u_sensorActivity) * smoothstep(0.010, 0.12, dist);
    vec2 sensorAcc = clamp(u_sensorForce, vec2(-1.45), vec2(1.45)) * (sensorGate * 1.45);

    float k = ((18.0 + (1.0 - u_energy) * 28.0) * u_targetAttraction) / effMass;
    float c = ((0.68 + 0.44 * (1.0 - u_energy)) * u_damping) * 2.0 * sqrt(k);
    vec2 instabAcc = vec2(0.0);
    if (u_instability > 0.05) {
      float phI = float(gl_VertexID) * 0.618 + u_time * 9.5;
      instabAcc = vec2(cos(phI), sin(phI * 1.13)) * (0.38 * u_instability * (0.25 + 0.75 * u_energy));
    }
    vec2 acc = flow * curlAmp + vortexForce + sensorAcc + instabAcc + toTarget * k - vel * c;

    // In Magic 8-Ball core-detail mode, gently contain core fluid particles within the central lens
    if (u_detailMode > 0.5 && length(a_target - vec2(0.5)) <= u_detailRadius) {
      float maxCoreR = u_detailRadius + 0.025;
      if (rCenter > maxCoreR) {
        acc -= (fromCenter / (rCenter + 0.001)) * ((rCenter - maxCoreR) * 42.0);
      }
    }

    // Localized touch impulse wave
    if (u_touchImpulse > 0.05) {
      vec2 td2 = pos - u_touchPos;
      float tdist = length(td2);
      if (tdist < 0.16 && tdist > 0.002) {
        acc += (td2 / tdist) * ((1.0 - tdist / 0.16) * 1.45 * u_touchImpulse);
      }
    }

    bool pointerNear = false;
    if (u_pointerActive > 0.5) {
      vec2 pd = pos - u_pointer;
      float pdist = length(pd);
      if (pdist < 0.11 && pdist > 0.001) {
        pointerNear = true;
        float push = (1.0 - pdist / 0.11) * 1.65;
        vec2 pn = pd / pdist;
        acc += (pn + vec2(-pn.y, pn.x) * 0.55) * push;
      }
    }

    vel += acc * u_dt;
    float spd = length(vel);
    if (spd > 2.5) vel *= (2.5 / spd);
    pos += vel * u_dt;

    if (pos.x < 0.005) { pos.x = 0.005; vel.x *= -0.35; }
    if (pos.x > 0.995) { pos.x = 0.995; vel.x *= -0.35; }
    if (pos.y < 0.005) { pos.y = 0.005; vel.y *= -0.35; }
    if (pos.y > 0.995) { pos.y = 0.995; vel.y *= -0.35; }

    float distAfter = length(a_target - pos);
    float speedAfter = length(vel);
    if (!pointerNear && u_energy < 0.55 && distAfter < 0.0045 && speedAfter < 0.055) {
      pos = a_target;
      vel = vec2(0.0);
      pulse = 1.0;
      stateFlag = 1.0;
    }

    v_pos = pos;
    v_vel = vel;
    v_state = vec2(pulse, stateFlag);
  }
  `;

  var DUMMY_FS = `#version 300 es
  precision lowp float;
  out vec4 outColor;
  void main() { outColor = vec4(0.0); }
  `;

  var MASK_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec2 a_cellUv;
  layout(location = 1) in vec2 a_state;
  out float v_val;
  void main() {
    if (abs(a_state.x) < 0.5) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      gl_PointSize = 1.0;
      v_val = 0.0;
      return;
    }
    vec2 clip = vec2(a_cellUv.x * 2.0 - 1.0, 1.0 - a_cellUv.y * 2.0);
    gl_Position = vec4(clip, 0.0, 1.0);
    gl_PointSize = 1.0;
    v_val = a_state.x > 0.5 ? 1.0 : 0.0;
  }
  `;

  var MASK_FS = `#version 300 es
  precision lowp float;
  in float v_val;
  out vec4 outColor;
  void main() { outColor = vec4(v_val, 0.0, 0.0, 1.0); }
  `;

  var FULL_VS = `#version 300 es
  precision mediump float;
  const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  out vec2 v_uv;
  void main() {
    vec2 p = POS[gl_VertexID];
    v_uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
    gl_Position = vec4(p, 0.0, 1.0);
  }
  `;

  // Exact rectangular & square integer texelFetch snapshot
  var SNAPSHOT_FS = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  out vec4 outColor;
  uniform sampler2D u_inTex;
  uniform sampler2D u_maskTex;
  uniform ivec2 u_texDims;
  uniform int u_cellSize;
  uniform ivec2 u_gridDims;
  void main() {
    vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
    vec4 src = texture(u_inTex, uv);
    ivec2 texPx = clamp(ivec2(floor(uv * vec2(u_texDims))), ivec2(0), u_texDims - ivec2(1));
    ivec2 cell = texPx / max(1, u_cellSize);
    ivec2 maskCoord = clamp(ivec2(cell.x, u_gridDims.y - 1 - cell.y), ivec2(0), u_gridDims - ivec2(1));
    float occ = texelFetch(u_maskTex, maskCoord, 0).r;
    outColor = vec4(src.rgb, src.a * step(0.5, occ));
  }
  `;

  // Exact rectangular & square integer texelFetch composite + subtle event-driven tilt sheen
  var COMP_FS = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  out vec4 outColor;

  uniform sampler2D u_outTex;
  uniform sampler2D u_inTex;
  uniform sampler2D u_maskTex;
  uniform ivec2 u_texDims;
  uniform int u_cellSize;
  uniform ivec2 u_gridDims;
  uniform int u_debugLayer;
  uniform float u_fragRadius;
  uniform vec2 u_origin;
  uniform float u_hasOutgoing;
  uniform float u_releaseVariation;
  uniform vec2 u_tiltLight;
  uniform float u_detailMode;
  uniform float u_detailRadius;

  float hashNoise(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec3 bg = vec3(0.0, 0.0, 0.0);
    vec4 outTex = texture(u_outTex, v_uv);
    vec4 inTex  = texture(u_inTex, v_uv);
    ivec2 texPx = clamp(ivec2(floor(v_uv * vec2(u_texDims))), ivec2(0), u_texDims - ivec2(1));
    ivec2 cell  = texPx / max(1, u_cellSize);
    ivec2 maskCoord = clamp(ivec2(cell.x, u_gridDims.y - 1 - cell.y), ivec2(0), u_gridDims - ivec2(1));
    float occ   = texelFetch(u_maskTex, maskCoord, 0).r;

    if (u_debugLayer == 1) { outColor = vec4(bg, 1.0); return; }
    if (u_debugLayer == 3) { outColor = vec4(occ >= 0.5 ? vec3(0.51, 0.85, 0.95) : bg, 1.0); return; }
    if (u_debugLayer == 5) { outColor = vec4(mix(bg, inTex.rgb, inTex.a), 1.0); return; }

    float outMask = 0.0;
    if (u_hasOutgoing > 0.5 && u_fragRadius < 1.35) {
      float dOrig = length(v_uv - u_origin);
      float jitter = (hashNoise(floor(v_uv * 128.0)) - 0.5) * u_releaseVariation;
      if (u_detailMode > 0.5) {
        // Magic 8-Ball detail transition: dissolve ONLY inside the central core
        float dCore = length(v_uv - vec2(0.5));
        outMask = (dCore <= u_detailRadius && (dCore + jitter * 0.45) > u_fragRadius * 0.42) ? 1.0 : 0.0;
      } else {
        outMask = (dOrig + jitter) > u_fragRadius ? 1.0 : 0.0;
      }
    }

    if (u_debugLayer == 4) { outColor = vec4(mix(bg, outTex.rgb, outTex.a * outMask), 1.0); return; }

    float inReveal = step(0.5, occ);
    if (u_debugLayer == 2) { outColor = vec4(mix(bg, inTex.rgb, inTex.a * inReveal), 1.0); return; }

    vec3 col = mix(bg, outTex.rgb, outTex.a * outMask);
    vec3 inCol = inTex.rgb;
    // Restrained directional metallic sheen from device tilt (strictly on materialized pixels only!)
    float tiltMag = length(u_tiltLight);
    if (tiltMag > 0.005 && inReveal > 0.5 && inTex.a > 0.1) {
      float sheen = clamp(dot(v_uv - vec2(0.5), u_tiltLight) * 0.34, -0.10, 0.14);
      inCol = clamp(inCol + vec3(0.95, 0.86, 0.68) * max(0.0, sheen) + vec3(0.51, 0.72, 0.84) * max(0.0, -sheen), vec3(0.0), vec3(1.0));
    }
    col = mix(col, inCol, inTex.a * inReveal);
    outColor = vec4(col, 1.0);
  }
  `;

  var DRAW_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec2 a_pos;
  layout(location = 1) in vec2 a_vel;
  layout(location = 2) in vec3 a_outCol;
  layout(location = 3) in vec3 a_inCol;
  layout(location = 4) in vec2 a_state;

  uniform float u_energy;
  uniform float u_pointSize;
  uniform float u_rgbSeparation;
  uniform float u_rgbPersistence;
  uniform float u_goldIntensity;
  uniform float u_concordIntensity;
  uniform float u_emberIntensity;
  uniform float u_glowLuminosity;
  uniform float u_colorVariation;
  uniform float u_instability;
  uniform float u_rgbSpread;

  out vec3 v_col;
  out float v_alpha;

  void main() {
    if (a_state.y >= 0.5) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      gl_PointSize = 1.0;
      v_alpha = 0.0;
      v_col = vec3(0.0);
      return;
    }

    float speed = length(a_vel);
    int ch = gl_VertexID % 3;
    float idHash = fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453);

    vec3 rgb = ch == 0 ? vec3(0.90, 0.36, 0.28) : (ch == 1 ? vec3(0.32, 0.84, 0.56) : vec3(0.42, 0.76, 0.94));
    vec3 baseCol = mix(a_inCol, a_outCol, clamp(u_energy * 1.10, 0.0, 1.0));

    vec3 goldTone = vec3(0.773, 0.635, 0.404);
    vec3 concordTone = vec3(0.514, 0.722, 0.843);
    vec3 emberTone = vec3(0.784, 0.471, 0.196);

    float warmWeight = clamp((u_goldIntensity - 0.8) * 0.26, -0.15, 0.28);
    float coolWeight = clamp((u_concordIntensity - 0.8) * 0.26, -0.15, 0.28);
    float emberWeight = clamp(u_emberIntensity * 0.22 * (0.35 + speed * 0.85) * (idHash > 0.55 ? 1.0 : 0.25), 0.0, 0.55);

    baseCol = mix(baseCol, goldTone, max(0.0, warmWeight));
    baseCol = mix(baseCol, concordTone, max(0.0, coolWeight) * (ch == 2 ? 1.1 : 0.65));
    baseCol = mix(baseCol, emberTone * 1.25, emberWeight);

    float rgbMix = clamp(((speed * 1.35 * u_rgbPersistence + u_energy * 0.42) * u_rgbSeparation) + (u_instability * 0.30), 0.0, 0.88);
    vec3 col = mix(baseCol, rgb, rgbMix);

    float toneShift = 1.0 + (idHash - 0.5) * 2.0 * u_colorVariation;
    col = clamp(col * toneShift * u_glowLuminosity, vec3(0.0), vec3(1.0));

    v_col = col;
    v_alpha = clamp((0.74 + speed * 0.42) * (0.78 + 0.22 * u_glowLuminosity), 0.20, 0.96);

    vec2 drawPos = a_pos;
    if (u_instability > 0.05) {
      float chShift = (float(ch) - 1.0) * 0.0028 * u_instability * max(0.5, u_rgbSpread);
      drawPos += vec2(chShift, -chShift * 0.55);
    }
    vec2 clip = vec2(drawPos.x * 2.0 - 1.0, 1.0 - drawPos.y * 2.0);
    gl_Position = vec4(clip, 0.0, 1.0);
    gl_PointSize = clamp(u_pointSize + (speed > 0.45 ? 0.75 : 0.0), 1.5, 8.0);
  }
  `;

  var DRAW_FS = `#version 300 es
  precision mediump float;
  in vec3 v_col;
  in float v_alpha;
  out vec4 outColor;
  void main() {
    if (v_alpha <= 0.02) discard;
    outColor = vec4(v_col, v_alpha);
  }
  `;

  var CHECK_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec2 a_state;
  void main() {
    if (a_state.y > 0.5 && a_state.y < 1.5) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    else gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
    gl_PointSize = 1.0;
  }
  `;

  var CHECK_FS = `#version 300 es
  precision lowp float;
  out vec4 outColor;
  void main() { outColor = vec4(1.0); }
  `;

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error("Shader compile error: " + info);
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc, tfVaryings, expectedAttribs) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    if (tfVaryings) gl.transformFeedbackVaryings(prog, tfVaryings, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      var info = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error("Program link error: " + info);
    }
    if (expectedAttribs) {
      var keys = Object.keys(expectedAttribs);
      for (var i = 0; i < keys.length; i++) {
        var actual = gl.getAttribLocation(prog, keys[i]);
        if (actual !== expectedAttribs[keys[i]]) {
          throw new Error("WebGL2 attrib mismatch for " + keys[i] + ": expected " + expectedAttribs[keys[i]] + ", got " + actual);
        }
      }
    }
    return prog;
  }

  function createWebGL2V5Renderer(canvas, options) {
    var opts = options || {};
    var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error("WebGL2 unavailable");

    var Presets = root.DigitalMatterPresetsV5;
    var params = Presets ? Presets.sanitizeArtistic(opts.artisticParams).params : Object.assign({}, opts.artisticParams || {});
    var physParams = Presets ? Presets.sanitizePhysical(opts.physicalParams).params : {
      touchImpulse: 0.65, gravityInfluence: 0.22, motionInertia: 0.18, tiltIllumination: 0.22, parallaxDepth: 2.0
    };

    // Snapshotted per-transition NEXT parameters (Section 51 honesty)
    var activeFragImpulse = params.fragImpulse;
    var activeReleaseVariation = params.releaseVariation;

    var timerExt = null;
    var loseExt = null;
    var particleBudget = Math.max(500, Math.min(MAX_CAPACITY, Math.round(opts.particleCount || 16000)));
    var activeCount = 0;
    var maskW = 256, maskH = 256;
    var inTexW = 512, inTexH = 512;
    var outTexW = 512, outTexH = 512;
    var cellSize = 4;

    var debugLayer = opts.debugMode || 0;
    var reducedMotion = Boolean(opts.reducedMotion);
    var checkGlErrors = Boolean(opts.checkGlErrors);
    var glErrorCount = 0;
    var glErrorLog = [];
    var tfPassesCompleted = 0;
    var tfPassesFailed = 0;
    var stepMode = false;
    var hidden = false;

    var simTime = 0;
    var energy = 0;
    var fragRadius = 2.0;
    var origin = [0.5, 0.5];
    var swirlDir = 1;
    var activeElapsed = 0;
    var transitionWallStart = 0;
    var lastWallConvergenceMs = null;
    var lastArtisticConvergenceSec = null;
    var hasOutgoing = false;
    var isComplete = false;
    var isSleeping = false;
    var dissolveMode = false;
    var dissolveElapsed = 0;
    var dissolveCallback = null;
    var lifecycleState = "INIT";
    var sleepReason = "NONE";
    var contextLost = false;
    var contextLossCount = 0;
    var destroyed = false;

    var pointer = [0.5, 0.5];
    var pointerActive = false;
    var touchPos = [0.5, 0.5];
    var touchImpulseAmt = 0;
    var sensorState = { tiltX: 0, tiltY: 0, inertiaX: 0, inertiaY: 0 };
    var settledTiltX = 0;
    var settledTiltY = 0;
    var sensorActivity = 0;
    var sensorDetach = 0;
    var detailMode = false;
    var detailRadius = 0.242;
    var instabilityAmt = 0;
    var rgbSpreadAmt = 1.0;
    var simSpeedBoost = 1.0;

    var readIdx = 0;
    var rafId = null;
    var lastNow = 0;
    var currentBaked = null;
    var prevBaked = null;

    var pendingTimerQueries = [];
    var pendingCompletionQueries = [];
    var lastGpuMs = null;

    var simProg, maskProg, snapProg, compProg, drawProg, checkProg;
    var posBufs, velBufs, stateBufs, targetPosBuf, cellUvBuf, outColBuf, inColBuf, massBuf;
    var simVaos, maskVaos, drawVaos, checkVaos, tfObj;
    var outTex, outFbo, inTex, maskTex, maskFbo, checkTex, checkFbo;

    function getBaker() { return root.DigitalMatterLedgerBakerV7 || root.DigitalMatterBakerV5 || root.DigitalMatterBakerV4; }

    function makeTex(filter) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    function allocateMaskFbo(gw, gh) {
      maskW = Math.max(16, gw | 0);
      maskH = Math.max(16, gh | 0);
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, maskW, maskH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, maskFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, maskTex, 0);
      gl.viewport(0, 0, maskW, maskH);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function allocateOutFbo(ow, oh) {
      outTexW = Math.max(64, ow | 0);
      outTexH = Math.max(64, oh | 0);
      gl.bindTexture(gl.TEXTURE_2D, outTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, outTexW, outTexH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function initResources() {
      readIdx = 0;
      pendingTimerQueries = [];
      pendingCompletionQueries = [];

      timerExt = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      loseExt = gl.getExtension("WEBGL_lose_context");

      simProg = createProgram(gl, SIM_VS, DUMMY_FS, ["v_pos", "v_vel", "v_state"], {
        a_pos: 0, a_vel: 1, a_target: 2, a_mass: 3, a_state: 4
      });
      maskProg = createProgram(gl, MASK_VS, MASK_FS, null, { a_cellUv: 0, a_state: 1 });
      snapProg = createProgram(gl, FULL_VS, SNAPSHOT_FS);
      compProg = createProgram(gl, FULL_VS, COMP_FS);
      drawProg = createProgram(gl, DRAW_VS, DRAW_FS, null, {
        a_pos: 0, a_vel: 1, a_outCol: 2, a_inCol: 3, a_state: 4
      });
      checkProg = createProgram(gl, CHECK_VS, CHECK_FS, null, { a_state: 0 });

      var startup = getBaker().createConcordStartupState(MAX_CAPACITY, 0x51A70C0D);
      var initState = new Float32Array(MAX_CAPACITY * 2);
      var initMass = new Float32Array(MAX_CAPACITY);
      for (var i = 0; i < MAX_CAPACITY; i++) {
        initState[i * 2] = 0.0;
        initState[i * 2 + 1] = 0.0;
        initMass[i] = 0.80 + ((i * 3571) % 100) / 220;
      }

      function makeBuf(data, usage) {
        var b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, usage);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        return b;
      }

      posBufs = [makeBuf(startup.pos, gl.DYNAMIC_COPY), makeBuf(startup.pos, gl.DYNAMIC_COPY)];
      velBufs = [makeBuf(startup.vel, gl.DYNAMIC_COPY), makeBuf(startup.vel, gl.DYNAMIC_COPY)];
      stateBufs = [makeBuf(initState, gl.DYNAMIC_COPY), makeBuf(initState, gl.DYNAMIC_COPY)];
      targetPosBuf = makeBuf(MAX_CAPACITY * 2 * 4, gl.DYNAMIC_DRAW);
      cellUvBuf = makeBuf(MAX_CAPACITY * 2 * 4, gl.DYNAMIC_DRAW);
      outColBuf = makeBuf(startup.col, gl.DYNAMIC_DRAW);
      inColBuf = makeBuf(MAX_CAPACITY * 3 * 4, gl.DYNAMIC_DRAW);
      massBuf = makeBuf(initMass, gl.STATIC_DRAW);

      tfObj = gl.createTransformFeedback();
      simVaos = [gl.createVertexArray(), gl.createVertexArray()];
      maskVaos = [gl.createVertexArray(), gl.createVertexArray()];
      drawVaos = [gl.createVertexArray(), gl.createVertexArray()];
      checkVaos = [gl.createVertexArray(), gl.createVertexArray()];

      for (var k = 0; k < 2; k++) {
        gl.bindVertexArray(simVaos[k]);
        gl.bindBuffer(gl.ARRAY_BUFFER, posBufs[k]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, velBufs[k]); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, targetPosBuf); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, massBuf); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[k]); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(maskVaos[k]);
        gl.bindBuffer(gl.ARRAY_BUFFER, cellUvBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[k]); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(drawVaos[k]);
        gl.bindBuffer(gl.ARRAY_BUFFER, posBufs[k]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, velBufs[k]); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, outColBuf); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, inColBuf); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[k]); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(checkVaos[k]);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[k]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      }
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);

      outTex = makeTex(gl.NEAREST);
      outFbo = gl.createFramebuffer();
      allocateOutFbo(512, 512);

      inTex = makeTex(gl.NEAREST);
      maskTex = makeTex(gl.NEAREST);
      maskFbo = gl.createFramebuffer();
      allocateMaskFbo(256, 256);

      checkTex = makeTex(gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, checkTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      checkFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, checkFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, checkTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    initResources();

    function clearMaskFbo() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, maskFbo);
      gl.viewport(0, 0, maskW, maskH);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function uploadExactRequiredMask(baked) {
      var gw = baked.gridW || baked.gridDim;
      var gh = baked.gridH || baked.gridDim;
      if (gw !== maskW || gh !== maskH) allocateMaskFbo(gw, gh);
      var rgba = new Uint8Array(gw * gh * 4);
      var req = baked.requiredMaskBytes;
      for (var gy = 0; gy < gh; gy++) {
        var fboRow = gh - 1 - gy;
        for (var gx = 0; gx < gw; gx++) {
          var v = req[gy * gw + gx];
          var o = (fboRow * gw + gx) * 4;
          rgba[o] = v; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 255;
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    }

    function syncSettledParticleState(baked) {
      if (!baked) return;
      var zeros = new Float32Array(MAX_CAPACITY * 2);
      var crysState = new Float32Array(MAX_CAPACITY * 2);
      for (var i = 0; i < MAX_CAPACITY; i++) {
        crysState[i * 2] = 0.0;
        crysState[i * 2 + 1] = 1.0;
      }
      for (var k = 0; k < 2; k++) {
        gl.bindBuffer(gl.ARRAY_BUFFER, posBufs[k]);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.targetsPos.subarray(0, Math.min(baked.targetsPos.length, MAX_CAPACITY * 2)));
        gl.bindBuffer(gl.ARRAY_BUFFER, velBufs[k]);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, zeros);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[k]);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, crysState);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      uploadExactRequiredMask(baked);
    }

    function clearPendingQueries() {
      for (var i = 0; i < pendingTimerQueries.length; i++) gl.deleteQuery(pendingTimerQueries[i]);
      for (var j = 0; j < pendingCompletionQueries.length; j++) gl.deleteQuery(pendingCompletionQueries[j]);
      pendingTimerQueries = [];
      pendingCompletionQueries = [];
    }

    function setLifecycle(state, reason) {
      lifecycleState = state;
      sleepReason = reason || "NONE";
      if (typeof opts.onLifecycleChange === "function") {
        opts.onLifecycleChange(reason && reason !== "NONE" ? state + " (" + reason + ")" : state, state, sleepReason);
      }
    }

    function enterSleep(reason) {
      isSleeping = true;
      detailMode = false;
      sensorActivity = 0;
      sensorDetach = 0;
      settledTiltX = sensorState.tiltX;
      settledTiltY = sensorState.tiltY;
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      setLifecycle("SLEEPING", reason || "RECONSTRUCTION_COMPLETE");
    }

    function wake() {
      if (destroyed || contextLost || stepMode || hidden) return;
      isSleeping = false;
      setLifecycle("ACTIVE", "NONE");
      if (rafId === null) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function snapshotVisibleOutgoing(prevCfg) {
      var pw = prevCfg.width || prevCfg.size || 512;
      var ph = prevCfg.height || prevCfg.size || 512;
      if (outTexW !== pw || outTexH !== ph) allocateOutFbo(pw, ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
      gl.viewport(0, 0, outTexW, outTexH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(snapProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, inTex); gl.uniform1i(gl.getUniformLocation(snapProg, "u_inTex"), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(gl.getUniformLocation(snapProg, "u_maskTex"), 1);
      gl.uniform2i(gl.getUniformLocation(snapProg, "u_texDims"), pw, ph);
      gl.uniform1i(gl.getUniformLocation(snapProg, "u_cellSize"), prevCfg.cellSize || cellSize);
      gl.uniform2i(gl.getUniformLocation(snapProg, "u_gridDims"), prevCfg.gridW || prevCfg.gridDim || maskW, prevCfg.gridH || prevCfg.gridDim || maskH);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function setBakedTarget(baked, triggerDisruption, ox, oy, transitionOpts) {
      var tOpts = transitionOpts || {};
      var hadPrev = Boolean(currentBaked) && !tOpts.forceFreshStartup;
      var prevWasComplete = isComplete;
      prevBaked = currentBaked;
      currentBaked = baked;
      dissolveMode = false;
      dissolveCallback = null;

      activeCount = Math.min(MAX_CAPACITY, baked.activeCount);
      inTexW = baked.width || baked.size || 512;
      inTexH = baked.height || baked.size || 512;
      cellSize = baked.cellSize || 1;
      var gw = baked.gridW || baked.gridDim;
      var gh = baked.gridH || baked.gridDim;

      // Snapshot NEXT-transition parameters cleanly (Section 51)
      activeFragImpulse = params.fragImpulse;
      activeReleaseVariation = params.releaseVariation;

      if (contextLost) return;
      clearPendingQueries();

      if (hadPrev && prevBaked) {
        var pw = prevBaked.width || prevBaked.size || 512;
        var ph = prevBaked.height || prevBaked.size || 512;
        if (prevWasComplete) {
          if (outTexW !== pw || outTexH !== ph) allocateOutFbo(pw, ph);
          gl.bindTexture(gl.TEXTURE_2D, outTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, prevBaked.canvas);
          gl.bindBuffer(gl.ARRAY_BUFFER, outColBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, prevBaked.targetsCol.subarray(0, Math.min(prevBaked.targetsCol.length, MAX_CAPACITY * 3)));
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          hasOutgoing = true;
        } else {
          snapshotVisibleOutgoing(prevBaked);
          gl.bindBuffer(gl.ARRAY_BUFFER, outColBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, prevBaked.targetsCol.subarray(0, Math.min(prevBaked.targetsCol.length, MAX_CAPACITY * 3)));
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          hasOutgoing = true;
        }
      } else {
        hasOutgoing = false;
      }

      gl.bindTexture(gl.TEXTURE_2D, inTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, baked.canvas);
      gl.bindBuffer(gl.ARRAY_BUFFER, targetPosBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.targetsPos.subarray(0, Math.min(baked.targetsPos.length, MAX_CAPACITY * 2)));
      gl.bindBuffer(gl.ARRAY_BUFFER, cellUvBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.cellCoords.subarray(0, Math.min(baked.cellCoords.length, MAX_CAPACITY * 2)));
      gl.bindBuffer(gl.ARRAY_BUFFER, inColBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.targetsCol.subarray(0, Math.min(baked.targetsCol.length, MAX_CAPACITY * 3)));
      gl.bindBuffer(gl.ARRAY_BUFFER, null);

      if (gw !== maskW || gh !== maskH) allocateMaskFbo(gw, gh);

      if (reducedMotion) {
        hasOutgoing = false;
        fragRadius = 2.0;
        energy = 0;
        isComplete = true;
        syncSettledParticleState(baked);
        renderOnce(0.016, false);
        enterSleep("REDUCED_MOTION");
        return;
      }

      if (triggerDisruption) {
        instabilityAmt = tOpts.unstableManifestation ? Math.max(0, Math.min(1.0, Number(tOpts.instability != null ? tOpts.instability : 0.78))) : 0;
        rgbSpreadAmt = Number.isFinite(tOpts.rgbSpread) ? Math.max(0.5, Math.min(2.5, tOpts.rgbSpread)) : 1.0;
        simSpeedBoost = Number.isFinite(tOpts.speedMultiplier) ? Math.max(0.5, Math.min(3.5, tOpts.speedMultiplier)) : 1.0;
        var isCoreDetail = Boolean(tOpts.transitionStyle === "core_detail" && hadPrev && prevBaked);
        detailMode = isCoreDetail;
        if (isCoreDetail && Number.isFinite(tOpts.coreRadius)) {
          detailRadius = Math.max(0.14, Math.min(0.32, tOpts.coreRadius));
        }

        if (isCoreDetail) {
          // Magic 8-Ball core-only organic transition:
          // Keep outer mechanical structure 100% crystallized & crisp; dissolve & emerge ONLY inside the central core!
          var gwD = baked.gridW || baked.gridDim;
          var ghD = baked.gridH || baked.gridDim;
          if (gwD !== maskW || ghD !== maskH) allocateMaskFbo(gwD, ghD);
          var outerMaskRgba = new Uint8Array(gwD * ghD * 4);
          var reqD = baked.requiredMaskBytes;
          for (var gyD = 0; gyD < ghD; gyD++) {
            var fboRowD = ghD - 1 - gyD;
            var nyCell = (gyD + 0.5) / ghD;
            for (var gxD = 0; gxD < gwD; gxD++) {
              var nxCell = (gxD + 0.5) / gwD;
              var dFromCenter = Math.hypot(nxCell - 0.5, nyCell - 0.5);
              var keepOuter = dFromCenter > detailRadius;
              var vD = keepOuter ? reqD[gyD * gwD + gxD] : 0;
              var oD = (fboRowD * gwD + gxD) * 4;
              outerMaskRgba[oD] = vD; outerMaskRgba[oD + 1] = 0; outerMaskRgba[oD + 2] = 0; outerMaskRgba[oD + 3] = 255;
            }
          }
          gl.bindTexture(gl.TEXTURE_2D, maskTex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gwD, ghD, gl.RGBA, gl.UNSIGNED_BYTE, outerMaskRgba);

          isComplete = false;
          activeElapsed = 0;
          transitionWallStart = performance.now();
          energy = 0.58;
          origin = [0.5, 0.5];
          swirlDir = -swirlDir;
          fragRadius = 0.0;

          var detPos = new Float32Array(MAX_CAPACITY * 2);
          var detVel = new Float32Array(MAX_CAPACITY * 2);
          var detState = new Float32Array(MAX_CAPACITY * 2);
          var nLen = Math.min(baked.targetsPos.length / 2, MAX_CAPACITY);
          for (var di = 0; di < nLen; di++) {
            var txD = baked.targetsPos[di * 2];
            var tyD = baked.targetsPos[di * 2 + 1];
            var dxC = txD - 0.5;
            var dyC = tyD - 0.5;
            var rC = Math.hypot(dxC, dyC);
            if (rC <= detailRadius) {
              // Core particle: detach organically with subtle Magic 8-Ball swirl + buoyant drift
              var angleD = Math.atan2(dyC, dxC);
              var jitterD = ((di * 2654435761) >>> 0) / 4294967296;
              var swirlSpd = 0.14 + jitterD * 0.18;
              var driftR = (jitterD - 0.5) * 0.032;
              detPos[di * 2] = Math.max(0.24, Math.min(0.76, txD + Math.cos(angleD + 1.1 * swirlDir) * driftR));
              detPos[di * 2 + 1] = Math.max(0.24, Math.min(0.76, tyD + Math.sin(angleD + 1.1 * swirlDir) * driftR));
              detVel[di * 2] = (-Math.sin(angleD) * swirlDir) * swirlSpd + (txD - 0.5) * 0.12;
              detVel[di * 2 + 1] = (Math.cos(angleD) * swirlDir) * swirlSpd + (tyD - 0.5) * 0.12;
              detState[di * 2] = 0.0;
              detState[di * 2 + 1] = 0.0;
            } else {
              // Outer mechanical structure: stays completely stable & crystallized
              detPos[di * 2] = txD;
              detPos[di * 2 + 1] = tyD;
              detVel[di * 2] = 0.0;
              detVel[di * 2 + 1] = 0.0;
              detState[di * 2] = 0.0;
              detState[di * 2 + 1] = 1.0;
            }
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, posBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, detPos);
          gl.bindBuffer(gl.ARRAY_BUFFER, velBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, detVel);
          gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, detState);
          gl.bindBuffer(gl.ARRAY_BUFFER, null);

          // Small tactile physical response on the tapped left/right control itself
          if (ox != null && oy != null && Math.hypot(ox - 0.5, oy - 0.5) > detailRadius) {
            touchPos = [ox, oy];
            touchImpulseAmt = 0.34;
          }

          if (stepMode) {
            setLifecycle("PAUSED_STEP", "STEP_MODE");
            renderOnce(0.016, true);
          } else {
            wake();
          }
          return;
        }

        clearMaskFbo();
        isComplete = false;
        activeElapsed = 0;
        transitionWallStart = performance.now();
        energy = 1.0;
        origin = [ox != null ? ox : 0.5, oy != null ? oy : 0.5];
        swirlDir = -swirlDir;

        var resetState = new Float32Array(MAX_CAPACITY * 2);
        if (hadPrev && prevWasComplete) {
          gl.bindBuffer(gl.ARRAY_BUFFER, posBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, prevBaked.targetsPos.subarray(0, Math.min(prevBaked.targetsPos.length, MAX_CAPACITY * 2)));
          gl.bindBuffer(gl.ARRAY_BUFFER, velBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(MAX_CAPACITY * 2));
          for (var i = 0; i < MAX_CAPACITY; i++) { resetState[i * 2] = 0.0; resetState[i * 2 + 1] = 2.0; }
          fragRadius = 0.0;
        } else if (!hadPrev) {
          var startup = tOpts.startupMode === "crt" && getBaker().createCrtEmergenceStartupState
            ? getBaker().createCrtEmergenceStartupState(MAX_CAPACITY, tOpts.emergenceSpread || 0.22, 0xC470E517)
            : getBaker().createConcordStartupState(MAX_CAPACITY, 0x51A70C0D);
          gl.bindBuffer(gl.ARRAY_BUFFER, posBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, startup.pos);
          gl.bindBuffer(gl.ARRAY_BUFFER, velBufs[readIdx]);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, startup.vel);
          gl.bindBuffer(gl.ARRAY_BUFFER, outColBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, startup.col);
          for (var s = 0; s < MAX_CAPACITY; s++) { resetState[s * 2] = 0.0; resetState[s * 2 + 1] = 0.0; }
          fragRadius = 1.5;
        } else {
          for (var j = 0; j < MAX_CAPACITY; j++) { resetState[j * 2] = 0.0; resetState[j * 2 + 1] = 0.0; }
          fragRadius = 0.0;
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[readIdx]);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, resetState);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        if (stepMode) {
          setLifecycle("PAUSED_STEP", "STEP_MODE");
          renderOnce(0.016, true);
        } else {
          wake();
        }
      }
    }

    function pollGpuTimerQueries() {
      if (!timerExt || pendingTimerQueries.length === 0) return;
      var disjoint = gl.getParameter(timerExt.GPU_DISJOINT_EXT);
      while (pendingTimerQueries.length > 0) {
        var q = pendingTimerQueries[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        pendingTimerQueries.shift();
        if (!disjoint) lastGpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(q);
      }
    }

    function pollCompletionQueries() {
      var confirmed = false;
      while (pendingCompletionQueries.length > 0) {
        var q = pendingCompletionQueries[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        pendingCompletionQueries.shift();
        var anyIncomplete = gl.getQueryParameter(q, gl.QUERY_RESULT);
        gl.deleteQuery(q);
        if (!anyIncomplete) confirmed = true;
      }
      return confirmed;
    }

    function checkGlStep(stepName) {
      if (!checkGlErrors || typeof gl.getError !== "function") return 0;
      var err = gl.getError();
      if (err !== 0) {
        glErrorCount += 1;
        if (glErrorLog.length < 64) glErrorLog.push({ step: stepName, code: err, readIdx: readIdx });
      }
      return err;
    }

    function runPhysicsSubstep(subDt) {
      simTime += subDt;
      activeElapsed += subDt;
      if (dissolveMode) dissolveElapsed += subDt;
      if (fragRadius < 1.5) fragRadius += subDt * (2.6 * params.waveSpeed);
      energy *= Math.pow(0.24, subDt / params.fluidPhase);
      if (energy < 0.003) energy = 0;
      if (touchImpulseAmt > 0) {
        touchImpulseAmt = Math.max(0, touchImpulseAmt - subDt * 6.0);
      }
      if (sensorDetach > 0) {
        sensorDetach = Math.max(0, sensorDetach - subDt * 3.8);
      }
      if (sensorActivity > 0) {
        sensorActivity = Math.max(0, sensorActivity - subDt * 1.15);
      }

      var writeIdx = 1 - readIdx;
      var sfX = reducedMotion ? 0 : (sensorState.tiltX * Math.max(0.45, physParams.gravityInfluence * 2.2) + sensorState.inertiaX * Math.max(0.45, physParams.motionInertia * 2.4));
      var sfY = reducedMotion ? 0 : (sensorState.tiltY * Math.max(0.45, physParams.gravityInfluence * 2.2) + sensorState.inertiaY * Math.max(0.45, physParams.motionInertia * 2.4));

      gl.useProgram(simProg);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_dt"), subDt);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_time"), simTime);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_energy"), energy);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_fragRadius"), fragRadius);
      gl.uniform2f(gl.getUniformLocation(simProg, "u_origin"), origin[0], origin[1]);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_swirlDir"), swirlDir);
      gl.uniform2f(gl.getUniformLocation(simProg, "u_pointer"), pointer[0], pointer[1]);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_pointerActive"), pointerActive ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_releaseAll"), fragRadius >= 1.35 ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_dissolveMode"), dissolveMode ? 1.0 : 0.0);

      gl.uniform1f(gl.getUniformLocation(simProg, "u_fragImpulse"), activeFragImpulse);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_turbulence"), params.turbulence);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_vortexStrength"), params.vortexStrength);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_flowScale"), params.flowScale);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_flowSpeed"), params.flowSpeed);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_targetAttraction"), params.targetAttraction);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_damping"), params.damping);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_momentum"), params.momentum);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_releaseVariation"), activeReleaseVariation);

      gl.uniform2f(gl.getUniformLocation(simProg, "u_sensorForce"), sfX, sfY);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_sensorActivity"), sensorActivity);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_sensorDetach"), sensorDetach);
      gl.uniform2f(gl.getUniformLocation(simProg, "u_touchPos"), touchPos[0], touchPos[1]);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_touchImpulse"), touchImpulseAmt);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_detailMode"), detailMode ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_detailRadius"), detailRadius);
      gl.uniform1f(gl.getUniformLocation(simProg, "u_instability"), reducedMotion ? 0.0 : instabilityAmt);

      if (checkGlErrors && typeof gl.getError === "function") while (gl.getError() !== 0) {}

      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindVertexArray(simVaos[readIdx]);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tfObj);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, posBufs[writeIdx]);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, velBufs[writeIdx]);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 2, stateBufs[writeIdx]);
      var e1 = checkGlStep("bindBufferBase");

      gl.beginTransformFeedback(gl.POINTS);
      var e2 = checkGlStep("beginTransformFeedback");
      gl.drawArrays(gl.POINTS, 0, activeCount);
      var e3 = checkGlStep("drawArrays");
      gl.endTransformFeedback();
      var e4 = checkGlStep("endTransformFeedback");

      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, null);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 2, null);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      gl.bindVertexArray(null);
      gl.disable(gl.RASTERIZER_DISCARD);

      if (e1 === 0 && e2 === 0 && e3 === 0 && e4 === 0) {
        tfPassesCompleted += 1;
        readIdx = writeIdx;
      } else {
        tfPassesFailed += 1;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, maskFbo);
      gl.viewport(0, 0, maskW, maskH);
      gl.disable(gl.BLEND);
      gl.useProgram(maskProg);
      gl.bindVertexArray(maskVaos[readIdx]);
      gl.drawArrays(gl.POINTS, 0, activeCount);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function renderOnce(dt, advanceSim) {
      if (contextLost || destroyed || activeCount === 0) return { cpuSubmitMs: 0, gpuMs: lastGpuMs, completedNow: false };
      var cpuT0 = performance.now();

      pollGpuTimerQueries();
      var gpuCompleted = pollCompletionQueries();

      var tq = null;
      if (timerExt && pendingTimerQueries.length < 4) {
        tq = gl.createQuery();
        gl.beginQuery(timerExt.TIME_ELAPSED_EXT, tq);
      }

      if (advanceSim && !reducedMotion) {
        var totalEffDt = Math.min(0.033, Math.max(0.002, dt)) * params.simSpeed * simSpeedBoost;
        var substeps = Math.max(1, Math.min(6, Math.ceil(totalEffDt / MAX_SUBSTEP)));
        var subDt = totalEffDt / substeps;
        for (var s = 0; s < substeps; s++) runPhysicsSubstep(subDt);

        if (!dissolveMode && pendingCompletionQueries.length < 3) {
          var cq = gl.createQuery();
          gl.bindFramebuffer(gl.FRAMEBUFFER, checkFbo);
          gl.viewport(0, 0, 1, 1);
          gl.useProgram(checkProg);
          gl.bindVertexArray(checkVaos[readIdx]);
          gl.beginQuery(gl.ANY_SAMPLES_PASSED, cq);
          gl.drawArrays(gl.POINTS, 0, activeCount);
          gl.endQuery(gl.ANY_SAMPLES_PASSED);
          gl.bindVertexArray(null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          pendingCompletionQueries.push(cq);
        }
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      gl.useProgram(compProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, outTex); gl.uniform1i(gl.getUniformLocation(compProg, "u_outTex"), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, inTex);  gl.uniform1i(gl.getUniformLocation(compProg, "u_inTex"), 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(gl.getUniformLocation(compProg, "u_maskTex"), 2);
      gl.uniform2i(gl.getUniformLocation(compProg, "u_texDims"), inTexW, inTexH);
      gl.uniform1i(gl.getUniformLocation(compProg, "u_cellSize"), cellSize);
      gl.uniform2i(gl.getUniformLocation(compProg, "u_gridDims"), maskW, maskH);
      gl.uniform1i(gl.getUniformLocation(compProg, "u_debugLayer"), debugLayer);
      gl.uniform1f(gl.getUniformLocation(compProg, "u_fragRadius"), fragRadius);
      gl.uniform2f(gl.getUniformLocation(compProg, "u_origin"), origin[0], origin[1]);
      gl.uniform1f(gl.getUniformLocation(compProg, "u_hasOutgoing"), hasOutgoing ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(compProg, "u_releaseVariation"), activeReleaseVariation);
      var tlScale = reducedMotion ? 0 : physParams.tiltIllumination;
      gl.uniform2f(gl.getUniformLocation(compProg, "u_tiltLight"), sensorState.tiltX * tlScale, sensorState.tiltY * tlScale);
      gl.uniform1f(gl.getUniformLocation(compProg, "u_detailMode"), detailMode ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(compProg, "u_detailRadius"), detailRadius);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if ((debugLayer === 0 || debugLayer === 1) && !reducedMotion) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(drawProg);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_energy"), energy);
        var basePtSz = Math.max(2.0, Math.min(7.5, Math.round((canvas.width / inTexW) * cellSize)));
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_pointSize"), basePtSz * params.clusterScale);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_rgbSeparation"), params.rgbSeparation);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_rgbPersistence"), params.rgbPersistence);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_goldIntensity"), params.goldIntensity);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_concordIntensity"), params.concordIntensity);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_emberIntensity"), params.emberIntensity);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_glowLuminosity"), params.glowLuminosity);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_colorVariation"), params.colorVariation);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_instability"), reducedMotion ? 0.0 : instabilityAmt);
        gl.uniform1f(gl.getUniformLocation(drawProg, "u_rgbSpread"), reducedMotion ? 1.0 : rgbSpreadAmt);
        gl.bindVertexArray(drawVaos[readIdx]);
        gl.drawArrays(gl.POINTS, 0, activeCount);
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
      }

      if (tq) {
        gl.endQuery(timerExt.TIME_ELAPSED_EXT);
        pendingTimerQueries.push(tq);
      }

      return { cpuSubmitMs: performance.now() - cpuT0, gpuMs: lastGpuMs, completedNow: gpuCompleted };
    }

    function tick(now) {
      if (destroyed || contextLost || isSleeping || stepMode || hidden) { rafId = null; return; }
      var rafMs = now - lastNow;
      lastNow = now;
      var dt = Math.min(0.033, Math.max(0.004, rafMs / 1000));
      var perf = renderOnce(dt, true);

      if (typeof opts.onFrame === "function") {
        opts.onFrame({
          rafMs: rafMs,
          cpuSubmitMs: perf.cpuSubmitMs,
          gpuMs: perf.gpuMs,
          gpuTimerSupported: Boolean(timerExt),
          artisticSimSec: activeElapsed,
          wallElapsedMs: transitionWallStart ? (now - transitionWallStart) : 0,
          sleeping: false
        });
      }

      if (dissolveMode) {
        if (dissolveElapsed >= 0.34) {
          dissolveMode = false;
          var cb = dissolveCallback;
          dissolveCallback = null;
          enterSleep("DISSOLVED_TO_CRT");
          if (typeof cb === "function") cb();
          return;
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (perf.completedNow && activeElapsed > 0.25 && !pointerActive) {
        isComplete = true;
        hasOutgoing = false;
        lastArtisticConvergenceSec = activeElapsed;
        lastWallConvergenceMs = transitionWallStart ? (performance.now() - transitionWallStart) : null;
        renderOnce(0.016, false);
        enterSleep("RECONSTRUCTION_COMPLETE");
        return;
      }

      var watchdogSimSec = Math.max(14.0, 12.0 * params.fluidPhase);
      if (activeElapsed > watchdogSimSec && !pointerActive) {
        isSleeping = true;
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        setLifecycle("STALLED_WATCHDOG", "CONVERGENCE_TIMEOUT");
        return;
      }

      rafId = requestAnimationFrame(tick);
    }

    function sampleDiagnostics() {
      if (contextLost || destroyed || !currentBaked) return null;
      var prevArrayBuf = typeof gl.getParameter === "function" && gl.ARRAY_BUFFER_BINDING != null ? gl.getParameter(gl.ARRAY_BUFFER_BINDING) : null;
      var prevFbo = typeof gl.getParameter === "function" && gl.FRAMEBUFFER_BINDING != null ? gl.getParameter(gl.FRAMEBUFFER_BINDING) : null;

      var stBuf = new Float32Array(activeCount * 2);
      var maskPixels = new Uint8Array(maskW * maskH * 4);
      try {
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBufs[readIdx]);
        gl.getBufferSubData(gl.ARRAY_BUFFER, 0, stBuf);
        gl.bindFramebuffer(gl.FRAMEBUFFER, maskFbo);
        gl.readPixels(0, 0, maskW, maskH, gl.RGBA, gl.UNSIGNED_BYTE, maskPixels);
      } finally {
        gl.bindBuffer(gl.ARRAY_BUFFER, prevArrayBuf || null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo || null);
      }

      var waiting = 0, fluid = 0, crystallized = 0;
      for (var i = 0; i < activeCount; i++) {
        var f = stBuf[i * 2 + 1];
        if (f > 1.5) waiting += 1;
        else if (f > 0.5) crystallized += 1;
        else fluid += 1;
      }

      var completedOccupiedPixels = 0;
      var gridXY = currentBaked.cellGridXY;
      var cellPxCounts = currentBaked.cellPixelCounts;
      for (var c = 0; c < activeCount; c++) {
        var gx = gridXY[c * 2];
        var gy = gridXY[c * 2 + 1];
        var fboRow = maskH - 1 - gy;
        if (maskPixels[(fboRow * maskW + gx) * 4] >= 128) completedOccupiedPixels += cellPxCounts[c];
      }

      var reqPx = currentBaked.requiredOccupiedPixels;
      var remPx = Math.max(0, reqPx - completedOccupiedPixels);
      return {
        totalActiveParticles: activeCount,
        waitingParticles: waiting,
        fluidParticles: fluid,
        crystallizedParticles: crystallized,
        requiredOccupiedPixels: reqPx,
        completedOccupiedPixels: completedOccupiedPixels,
        remainingUnconstructedPixels: remPx,
        requiredCoveragePct: reqPx > 0 ? ((completedOccupiedPixels / reqPx) * 100).toFixed(2) + "%" : "100.00%",
        cellSize: cellSize,
        gridW: maskW,
        gridH: maskH,
        lifecycleState: lifecycleState,
        sleepReason: sleepReason,
        energy: energy.toFixed(3),
        activeElapsed: activeElapsed.toFixed(2) + "s",
        wallConvergenceMs: lastWallConvergenceMs,
        artisticConvergenceSec: lastArtisticConvergenceSec,
        contextLossCount: contextLossCount,
        glErrorCount: glErrorCount,
        tfPassesCompleted: tfPassesCompleted,
        tfPassesFailed: tfPassesFailed
      };
    }

    function onContextLost(ev) {
      ev.preventDefault();
      contextLost = true;
      contextLossCount += 1;
      isSleeping = true;
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      pendingTimerQueries = [];
      pendingCompletionQueries = [];
      setLifecycle("CONTEXT_LOST", "WEBGL_CONTEXT_LOST");
      if (typeof opts.onContextLost === "function") opts.onContextLost();
    }

    function onContextRestored() {
      contextLost = false;
      var restoreBaked = currentBaked;
      var wasDone = isComplete;
      prevBaked = null; currentBaked = null; hasOutgoing = false;
      initResources();
      if (restoreBaked) {
        if (reducedMotion || wasDone) {
          currentBaked = restoreBaked;
          activeCount = Math.min(MAX_CAPACITY, restoreBaked.activeCount);
          inTexW = restoreBaked.width || restoreBaked.size || 512;
          inTexH = restoreBaked.height || restoreBaked.size || 512;
          cellSize = restoreBaked.cellSize || 1;
          gl.bindTexture(gl.TEXTURE_2D, inTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, restoreBaked.canvas);
          gl.bindBuffer(gl.ARRAY_BUFFER, targetPosBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, restoreBaked.targetsPos.subarray(0, Math.min(restoreBaked.targetsPos.length, MAX_CAPACITY * 2)));
          gl.bindBuffer(gl.ARRAY_BUFFER, cellUvBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, restoreBaked.cellCoords.subarray(0, Math.min(restoreBaked.cellCoords.length, MAX_CAPACITY * 2)));
          gl.bindBuffer(gl.ARRAY_BUFFER, inColBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, restoreBaked.targetsCol.subarray(0, Math.min(restoreBaked.targetsCol.length, MAX_CAPACITY * 3)));
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          syncSettledParticleState(restoreBaked);
          isComplete = true;
          renderOnce(0.016, false);
          enterSleep(reducedMotion ? "REDUCED_MOTION" : "CONTEXT_RESTORED_COMPLETE");
        } else {
          setBakedTarget(restoreBaked, true, 0.5, 0.5);
        }
      }
      if (typeof opts.onContextRestored === "function") opts.onContextRestored();
    }

    canvas.addEventListener("webglcontextlost", onContextLost, false);
    canvas.addEventListener("webglcontextrestored", onContextRestored, false);

    return {
      name: "V5 WebGL2 (Adaptive Geometry + Physical Sensors + RC-11 Verified Engine)",
      maxParticles: MAX_CAPACITY,
      hasGpuTimer: Boolean(timerExt),
      setBakedTarget: setBakedTarget,
      updateQuietInPlace: function (baked) {
        if (!baked || contextLost || destroyed) return;
        currentBaked = baked;
        activeCount = Math.min(MAX_CAPACITY, baked.activeCount);
        inTexW = baked.width || baked.size || 512;
        inTexH = baked.height || baked.size || 512;
        cellSize = baked.cellSize || 1;
        var gw = baked.gridW || baked.gridDim;
        var gh = baked.gridH || baked.gridDim;

        gl.bindTexture(gl.TEXTURE_2D, inTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, baked.canvas);
        gl.bindBuffer(gl.ARRAY_BUFFER, targetPosBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.targetsPos.subarray(0, Math.min(baked.targetsPos.length, MAX_CAPACITY * 2)));
        gl.bindBuffer(gl.ARRAY_BUFFER, cellUvBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.cellCoords.subarray(0, Math.min(baked.cellCoords.length, MAX_CAPACITY * 2)));
        gl.bindBuffer(gl.ARRAY_BUFFER, inColBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, baked.targetsCol.subarray(0, Math.min(baked.targetsCol.length, MAX_CAPACITY * 3)));
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        if (gw !== maskW || gh !== maskH) allocateMaskFbo(gw, gh);

        if (isComplete || isSleeping || reducedMotion) {
          hasOutgoing = false;
          syncSettledParticleState(baked);
          renderOnce(0.016, false);
        }
      },
      setArtisticParams: function (next) {
        params = Presets ? Presets.sanitizeArtistic(Object.assign({}, params, next || {})).params : Object.assign({}, params, next || {});
        if (isSleeping && !contextLost && !destroyed) renderOnce(0.016, false);
      },
      setPhysicalParams: function (next) {
        physParams = Presets ? Presets.sanitizePhysical(Object.assign({}, physParams, next || {})).params : Object.assign({}, physParams, next || {});
      },
      setSensorForces: function (f) {
        if (!f) return;
        sensorState.tiltX = Number(f.tiltX) || 0;
        sensorState.tiltY = Number(f.tiltY) || 0;
        sensorState.inertiaX = Number(f.inertiaX) || 0;
        sensorState.inertiaY = Number(f.inertiaY) || 0;

        if (reducedMotion || contextLost || destroyed || hidden || stepMode) return;

        // Measure cumulative tilt displacement from settled posture (NOT 60Hz per-frame delta!)
        var tiltDisp = Math.hypot(sensorState.tiltX - settledTiltX, sensorState.tiltY - settledTiltY);
        var inertiaMag = Math.hypot(sensorState.inertiaX, sensorState.inertiaY);

        if (isSleeping && (tiltDisp >= 0.12 || inertiaMag >= 0.16)) {
          settledTiltX = sensorState.tiltX;
          settledTiltY = sensorState.tiltY;
          sensorActivity = Math.min(1.0, Math.max(0.58, tiltDisp * 1.45 + inertiaMag * 1.25));
          sensorDetach = Math.min(1.0, Math.max(0.42, tiltDisp * 1.20 + inertiaMag * 1.15));
          detailMode = false;
          isComplete = false;
          activeElapsed = 0;
          clearPendingQueries();
          wake();
          return;
        }

        if (!isSleeping && (tiltDisp >= 0.10 || inertiaMag >= 0.15)) {
          settledTiltX += (sensorState.tiltX - settledTiltX) * 0.35;
          settledTiltY += (sensorState.tiltY - settledTiltY) * 0.35;
          sensorActivity = Math.max(sensorActivity, Math.min(1.0, tiltDisp * 1.2 + inertiaMag * 1.1));
          if (inertiaMag >= 0.28) {
            sensorDetach = Math.max(sensorDetach, Math.min(0.65, inertiaMag * 0.75));
          }
          return;
        }

        // Secondary subtle tilt sheen when sleeping with micro-tilt below physical wake threshold
        if (isSleeping && physParams.tiltIllumination > 0.01) {
          renderOnce(0.016, false);
        }
      },
      triggerTouchImpulse: function (nx, ny, strength) {
        if (reducedMotion || contextLost || destroyed) return;
        touchPos = [nx, ny];
        touchImpulseAmt = Math.min(1.5, Math.max(0, Number(strength != null ? strength : physParams.touchImpulse)));
        if (touchImpulseAmt > 0.05 && isSleeping && !stepMode) {
          isComplete = false;
          activeElapsed = 0;
          clearPendingQueries();
          wake();
        }
      },
      triggerDissolveToPoint: function (onDone) {
        if (reducedMotion || contextLost || destroyed || activeCount === 0) {
          if (typeof onDone === "function") onDone();
          return;
        }
        dissolveMode = true;
        dissolveElapsed = 0;
        dissolveCallback = onDone;
        hasOutgoing = false;
        isComplete = false;
        clearPendingQueries();
        wake();
      },
      setHidden: function (isHid) {
        hidden = Boolean(isHid);
        if (hidden && rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        } else if (!hidden && !isSleeping && !stepMode && !destroyed && !contextLost && rafId === null) {
          lastNow = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      },
      setParticleCount: function (n) { particleBudget = Math.max(500, Math.min(MAX_CAPACITY, Math.round(n))); },
      setDebugMode: function (m) { debugLayer = m | 0; renderOnce(0.016, false); },
      setStepMode: function (on) {
        stepMode = Boolean(on);
        if (stepMode) {
          isSleeping = true;
          if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
          setLifecycle("PAUSED_STEP", "STEP_MODE");
        } else if (!isComplete && !reducedMotion) wake();
      },
      stepSingleFrame: function () { renderOnce(0.016, true); },
      setReducedMotion: function (rm) {
        reducedMotion = Boolean(rm);
        if (reducedMotion && currentBaked) {
          hasOutgoing = false; fragRadius = 2.0; energy = 0; isComplete = true; dissolveMode = false;
          syncSettledParticleState(currentBaked);
          renderOnce(0.016, false);
          enterSleep("REDUCED_MOTION");
        }
      },
      setPointer: function (nx, ny, active) {
        pointer = [nx, ny];
        pointerActive = Boolean(active);
        if (pointerActive && isSleeping && !reducedMotion && !stepMode && !contextLost && !hidden) {
          isComplete = false; activeElapsed = 0; transitionWallStart = performance.now();
          clearPendingQueries(); wake();
        }
      },
      resize: function (w, h) {
        var t0 = performance.now();
        canvas.width = Math.max(64, w | 0);
        canvas.height = Math.max(64, h | 0);
        renderOnce(0.016, false);
        return performance.now() - t0;
      },
      estimateMemoryMb: function () {
        var vboBytes = MAX_CAPACITY * 23 * 4;
        var texBytes = inTexW * inTexH * 8 + maskW * maskH * 4;
        return (vboBytes + texBytes) / (1024 * 1024);
      },
      sampleDiagnostics: sampleDiagnostics,
      setGlErrorCheck: function (on) { checkGlErrors = Boolean(on); },
      getGlErrorReport: function () {
        return { checkGlErrors: checkGlErrors, glErrorCount: glErrorCount, tfPassesCompleted: tfPassesCompleted, tfPassesFailed: tfPassesFailed, log: glErrorLog.slice() };
      },
      _testInspect: function () {
        return {
          getReadIdx: function () { return readIdx; },
          getPosBufs: function () { return posBufs; },
          getStateBufs: function () { return stateBufs; },
          getActiveSnapshot: function () { return { activeFragImpulse: activeFragImpulse, activeReleaseVariation: activeReleaseVariation }; },
          stepTick: function (dt) {
            var perf = renderOnce(dt || 0.016, true);
            if (perf.completedNow && activeElapsed > 0.25 && !pointerActive) {
              isComplete = true; hasOutgoing = false; renderOnce(0.016, false); enterSleep("RECONSTRUCTION_COMPLETE");
            }
            return perf;
          }
        };
      },
      simulateContextLoss: function () {
        if (loseExt) {
          loseExt.loseContext();
          setTimeout(function () { if (!destroyed) loseExt.restoreContext(); }, 1000);
          return true;
        }
        return false;
      },
      isSleeping: function () { return isSleeping; },
      isComplete: function () { return isComplete; },
      getLifecycleState: function () { return lifecycleState; },
      getSleepReason: function () { return sleepReason; },
      destroy: function () {
        destroyed = true; isSleeping = true;
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        clearPendingQueries();
        canvas.removeEventListener("webglcontextlost", onContextLost);
        canvas.removeEventListener("webglcontextrestored", onContextRestored);
      }
    };
  }

  root.DigitalMatterWebGL2V5 = {
    createRenderer: createWebGL2V5Renderer,
    SHADERS: { SIM_VS: SIM_VS, MASK_VS: MASK_VS, DRAW_VS: DRAW_VS, CHECK_VS: CHECK_VS, SNAPSHOT_FS: SNAPSHOT_FS, COMP_FS: COMP_FS }
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
