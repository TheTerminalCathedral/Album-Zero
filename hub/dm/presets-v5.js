/**
 * Digital Matter Laboratory V5 — Versioned Artistic, Physical-Interaction & CRT Parameter Specs
 *
 * Preserves the exact 20 V4 approved artistic parameters and exact Beyond Interpretation defaults.
 * Separates:
 *   1. Approved artistic simulation parameters (20 params, hardware-independent).
 *   2. Physical interaction & motion sensor parameters (7 params, conservative defaults).
 *   3. CRT gateway presentation parameters (10 params, WCAG-safe restrained luminance).
 *
 * Supports versioned JSON export/import (`daj-digital-matter-preset-v5`) with full backward
 * compatibility for importing `daj-digital-matter-preset-v4` presets.
 * Zero persistent browser storage. Zero code execution.
 */
(function (root) {
  "use strict";

  var SCHEMA_V5 = "daj-digital-matter-preset-v5";
  var SCHEMA_V4 = "daj-digital-matter-preset-v4";
  var HARDWARE_KEYS = ["particleCount", "resolution", "rendererKind", "renderer", "budget", "dpr", "qualityProfile", "geometryMode"];

  // Exact 20 V4 approved artistic parameters (values & ranges preserved identically;
  // rendererScope & mode accurately documented per Section 51 audit).
  var ARTISTIC_SPEC = [
    { key: "simSpeed", group: "time", label: "Simulation Speed", unit: "x", min: 0.20, max: 1.50, step: 0.05, defaultValue: 0.65, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Continuous choreography tempo using fixed bounded substeps (<=16 ms).", visualEffect: "Controls overall tempo without altering spring stability.", convergenceImpact: "Wall duration scales inversely; artistic sim time invariant." },
    { key: "fragImpulse", group: "time", label: "Fragmentation Impulse", unit: "x", min: 0.30, max: 2.00, step: 0.05, defaultValue: 1.15, mode: "next-transition", rendererScope: "WebGL2 + Canvas 2D", description: "Initial kinetic burst velocity snapshotted at transition start.", visualEffect: "Controls how dramatically outgoing geometry shatters.", convergenceImpact: "Absorbed cleanly by critically damped spring." },
    { key: "turbulence", group: "time", label: "Turbulence (Curl)", unit: "", min: 0.00, max: 2.20, step: 0.05, defaultValue: 1.25, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Distance- and energy-gated curl-noise fluid amplitude.", visualEffect: "Shapes organic filament currents; decays strictly to 0 near target.", convergenceImpact: "Zero residual force at settlement." },
    { key: "vortexStrength", group: "time", label: "Vortex Swirl", unit: "", min: -1.50, max: 1.50, step: 0.05, defaultValue: 0.88, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Energy- and distance-gated orbital current around core center.", visualEffect: "Creates sweeping astrolabe currents or counter-rotating interruptions.", convergenceImpact: "Decays to 0 before crystallization." },
    { key: "flowScale", group: "time", label: "Flow-Field Scale", unit: "", min: 2.50, max: 11.00, step: 0.10, defaultValue: 6.20, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Spatial frequency of the 2D curl streamfunction.", visualEffect: "Broad architectural currents vs. intricate local eddies.", convergenceImpact: "Neutral; curl decays to zero." },
    { key: "flowSpeed", group: "time", label: "Flow Evolution Speed", unit: "x", min: 0.20, max: 2.50, step: 0.05, defaultValue: 0.95, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Temporal evolution rate of the curl streamfunction.", visualEffect: "Controls how quickly fluid currents twist mid-flight.", convergenceImpact: "Neutral." },
    { key: "targetAttraction", group: "time", label: "Target Attraction", unit: "x", min: 0.50, max: 2.00, step: 0.05, defaultValue: 1.00, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Multiplier on critically damped spring stiffness k.", visualEffect: "Crisp pull into geometry vs. looser sweeping arcs.", convergenceImpact: "Lower bound 0.50 guarantees finite-time convergence." },
    { key: "damping", group: "time", label: "Damping Ratio", unit: "x", min: 0.65, max: 1.45, step: 0.05, defaultValue: 1.00, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Multiplier on critical velocity damping c = 2*sqrt(k).", visualEffect: "Gentle expressive overshoot vs. crisp mechanical lock.", convergenceImpact: "Lower bound 0.65 prevents divergence." },
    { key: "momentum", group: "time", label: "Inertia / Momentum", unit: "x", min: 0.60, max: 1.60, step: 0.05, defaultValue: 1.00, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Scales effective fragment mass response.", visualEffect: "Heavier monumental feel vs. agile motion.", convergenceImpact: "Scales settling time proportionally." },

    { key: "waveSpeed", group: "material", label: "Wavefront Speed", unit: "x", min: 0.50, max: 2.20, step: 0.05, defaultValue: 1.00, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Propagation speed of the outgoing fragmentation wavefront.", visualEffect: "Controls how rapidly outgoing controls dissolve.", convergenceImpact: "All fragments still release deterministically." },
    { key: "releaseVariation", group: "material", label: "Release Variation", unit: "", min: 0.00, max: 0.16, step: 0.01, defaultValue: 0.06, mode: "next-transition", rendererScope: "WebGL2 + Canvas 2D", description: "Spatial jitter along the wavefront boundary (snapshotted at transition start).", visualEffect: "0.00 = crisp geometric ring; 0.16 = organic splintered break.", convergenceImpact: "Neutral." },
    { key: "fluidPhase", group: "material", label: "Fluid Phase Duration", unit: "x", min: 0.50, max: 2.00, step: 0.05, defaultValue: 1.25, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Energy decay time constant before attraction & crystallization dominate.", visualEffect: "Sustains expressive fluid vortices and RGB trails longer.", convergenceImpact: "Bounded so energy always decays to 0.0." },
    { key: "clusterScale", group: "material", label: "Cluster Visual Scale", unit: "x", min: 0.75, max: 1.80, step: 0.05, defaultValue: 1.05, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Graphical point size of moving fluid clusters only.", visualEffect: "Adjusts perceived grain of moving digital matter.", convergenceImpact: "Zero effect on stationary cell ownership." },

    { key: "rgbSeparation", group: "color", label: "RGB Separation", unit: "", min: 0.00, max: 1.00, step: 0.02, defaultValue: 0.66, mode: "live", rendererScope: "WebGL2 + Canvas 2D (moving fragments)", description: "Chromatic RGB channel separation intensity during fluid motion.", visualEffect: "Splits moving fragments into red/emerald/concord channels.", convergenceImpact: "Visual only." },
    { key: "rgbPersistence", group: "color", label: "RGB Persistence", unit: "x", min: 0.20, max: 1.80, step: 0.05, defaultValue: 1.15, mode: "live", rendererScope: "WebGL2 + Canvas 2D (moving fragments)", description: "How long RGB separation lingers as fragments decelerate.", visualEffect: "Keeps prismatic shimmer closer to arrival.", convergenceImpact: "Visual only." },
    { key: "goldIntensity", group: "color", label: "Archive Gold Weight", unit: "x", min: 0.30, max: 1.60, step: 0.05, defaultValue: 1.10, mode: "live", rendererScope: "WebGL2 + Canvas 2D (moving fragments)", description: "Archive Gold (#C5A267) harmonic tint weight on fluid fragments.", visualEffect: "Enhances warm gilded archival tones in flight.", convergenceImpact: "Visual only." },
    { key: "concordIntensity", group: "color", label: "Concord Blue Weight", unit: "x", min: 0.30, max: 1.60, step: 0.05, defaultValue: 1.00, mode: "live", rendererScope: "WebGL2 + Canvas 2D (moving fragments)", description: "Concord Blue-White (#83B8D7) harmonic tint weight on fluid fragments.", visualEffect: "Strengthens cool disciplined machine light in flight.", convergenceImpact: "Visual only." },
    { key: "emberIntensity", group: "color", label: "Human Ember Weight", unit: "x", min: 0.00, max: 1.80, step: 0.05, defaultValue: 1.10, mode: "live", rendererScope: "WebGL2 + Canvas 2D (moving fragments)", description: "Human Ember (#C87832) highlight weight on high-velocity currents.", visualEffect: "Adds warm human energy interrupting cool steel.", convergenceImpact: "Visual only." },
    { key: "glowLuminosity", group: "color", label: "Fragment Luminosity", unit: "x", min: 0.40, max: 1.45, step: 0.05, defaultValue: 1.02, mode: "live", rendererScope: "WebGL2 + Canvas 2D (moving fragments)", description: "Controlled fragment brightness lift under alpha blending (<= 0.96 alpha).", visualEffect: "Tunes luminous presence without additive white-out flashes.", convergenceImpact: "Visual only." },
    { key: "colorVariation", group: "color", label: "Cluster Color Variation", unit: "", min: 0.00, max: 0.50, step: 0.02, defaultValue: 0.18, mode: "live", rendererScope: "WebGL2 (moving fragments)", description: "Deterministic per-cluster tonal shimmer (WebGL2 shader; Canvas 2D uses discrete palette).", visualEffect: "Subtle artisanal 32-bit pixel shimmer across dense streams.", convergenceImpact: "Visual only." }
  ];

  // Separate Physical-Interaction & Motion Sensor Parameters (conservative defaults)
  var PHYSICAL_SPEC = [
    { key: "touchImpulse", group: "physical", label: "Touch Impulse Strength", unit: "x", min: 0.00, max: 1.50, step: 0.05, defaultValue: 0.65, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Localized physical compression/ripple when tapping a graphical control.", visualEffect: "Creates a crisp mechanical particle response at the tapped control.", convergenceImpact: "Bounded and immediately damped; never blocks navigation or sleep." },
    { key: "gravityInfluence", group: "physical", label: "Gravity Influence", unit: "", min: 0.00, max: 0.80, step: 0.02, defaultValue: 0.22, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Subtle directional drift from device tilt during the fluid phase.", visualEffect: "Gives moving digital matter a restrained sense of physical weight.", convergenceImpact: "Attenuates to 0.0 as energy & target distance approach settlement." },
    { key: "motionInertia", group: "physical", label: "Motion Inertia", unit: "", min: 0.00, max: 0.80, step: 0.02, defaultValue: 0.18, mode: "live", rendererScope: "WebGL2 + Canvas 2D", description: "Subtle lag/drift when the device accelerates laterally.", visualEffect: "Makes fluid streams lag briefly behind physical device movement.", convergenceImpact: "Clamped & attenuated to 0.0 before final crystallization." },
    { key: "sensorSmoothing", group: "physical", label: "Sensor Smoothing", unit: "", min: 0.05, max: 0.45, step: 0.02, defaultValue: 0.16, mode: "live", rendererScope: "Sensor Controller", description: "Low-pass filter alpha for orientation & acceleration readings.", visualEffect: "Lower values feel heavier and silkier; higher values respond faster.", convergenceImpact: "Prevents sensor jitter from perturbing fluid trajectories." },
    { key: "parallaxDepth", group: "physical", label: "Parallax Depth", unit: "px", min: 0.00, max: 6.00, step: 0.50, defaultValue: 2.00, mode: "live", rendererScope: "WebGL2 (subtle visual depth)", description: "Subtle background/specular layer parallax offset (control hitboxes never move).", visualEffect: "Adds gentle Cathedral depth without shifting interactive controls.", convergenceImpact: "Visual only; suppressed in Reduced Motion." },
    { key: "tiltIllumination", group: "physical", label: "Tilt Light Response", unit: "", min: 0.00, max: 0.60, step: 0.02, defaultValue: 0.22, mode: "live", rendererScope: "WebGL2", description: "Subtle directional golden/concord sheen shift when tilting device.", visualEffect: "Evokes light catching engraved metallic Cathedral rings.", convergenceImpact: "Event-driven & energy-conscious; zero continuous simulation loop." },
    { key: "motionSensitivity", group: "physical", label: "Motion Sensitivity", unit: "x", min: 0.20, max: 1.50, step: 0.05, defaultValue: 0.80, mode: "live", rendererScope: "Sensor Controller", description: "Global scale on sensor-derived inputs after dead-zone filtering.", visualEffect: "Adjusts responsiveness to subtle wrist tilts.", convergenceImpact: "Bounded by hard force clamps regardless of sensitivity." }
  ];

  // Separate CRT Gateway Presentation Parameters (WCAG-safe restrained luminance)
  var CRT_SPEC = [
    { key: "entranceMs", group: "crt", label: "Entrance Duration", unit: "ms", min: 260, max: 1200, step: 20, defaultValue: 640, mode: "next-transition", rendererScope: "CRT Gateway", description: "Total CRT power-off collapse duration before material emergence.", visualEffect: "Sets the mechanical tempo of the display shutdown.", convergenceImpact: "Presentation only." },
    { key: "collapseCurve", group: "crt", label: "Vertical Collapse Curve", unit: "", min: 0.40, max: 1.00, step: 0.05, defaultValue: 0.65, mode: "next-transition", rendererScope: "CRT Gateway", description: "Fraction of entrance spent collapsing vertically into a horizontal line.", visualEffect: "Higher values emphasize the vertical deflection drop.", convergenceImpact: "Presentation only." },
    { key: "contractionRatio", group: "crt", label: "Horizontal Contraction", unit: "", min: 0.20, max: 0.60, step: 0.05, defaultValue: 0.35, mode: "next-transition", rendererScope: "CRT Gateway", description: "Fraction of entrance spent contracting the horizontal line to a central point.", visualEffect: "Controls the crispness of the inward horizontal snap.", convergenceImpact: "Presentation only." },
    { key: "pointHoldMs", group: "crt", label: "Luminous Point Hold", unit: "ms", min: 40, max: 320, step: 10, defaultValue: 130, mode: "next-transition", rendererScope: "CRT Gateway", description: "Brief persistence of the central phosphor point before digital matter emerges.", visualEffect: "Creates a deliberate breath between surface shutdown and Cathedral emergence.", convergenceImpact: "Presentation only." },
    { key: "scanlineIntensity", group: "crt", label: "Scanline Intensity", unit: "", min: 0.00, max: 0.55, step: 0.05, defaultValue: 0.28, mode: "live", rendererScope: "CRT Gateway", description: "Restrained CRT scanline opacity during power-off/power-on transitions.", visualEffect: "Adds authentic analog display texture without harsh strobing.", convergenceImpact: "Presentation only." },
    { key: "rgbDisplacement", group: "crt", label: "CRT RGB Displacement", unit: "px", min: 0.00, max: 4.00, step: 0.50, defaultValue: 1.50, mode: "live", rendererScope: "CRT Gateway", description: "Minimal chromatic edge split on the collapsing/expanding CRT beam.", visualEffect: "Bridges the analog CRT line into RGB digital matter.", convergenceImpact: "Presentation only." },
    { key: "emergenceSpread", group: "crt", label: "Emergence Spread", unit: "", min: 0.10, max: 0.45, step: 0.02, defaultValue: 0.22, mode: "next-transition", rendererScope: "WebGL2 + Canvas 2D", description: "Initial distributed radius around the CRT point (guarantees zero center pile-up).", visualEffect: "Controls how tightly digital matter blooms outward from the phosphor point.", convergenceImpact: "Strictly >= 0.10 to prevent center pile-up." },
    { key: "exitMs", group: "crt", label: "Exit Duration", unit: "ms", min: 260, max: 1200, step: 20, defaultValue: 620, mode: "next-transition", rendererScope: "CRT Gateway", description: "Total CRT power-on expansion duration when returning to the host website.", visualEffect: "Sets the tempo of re-igniting the ordinary display.", convergenceImpact: "Presentation only." },
    { key: "ignitionGlow", group: "crt", label: "CRT Ignition Luminance", unit: "", min: 0.20, max: 0.85, step: 0.05, defaultValue: 0.55, mode: "live", rendererScope: "CRT Gateway", description: "Restrained peak luminance of the phosphor point/line (capped <= 0.85 for comfort).", visualEffect: "Avoids harsh full-screen white flashes while keeping crisp contrast.", convergenceImpact: "Presentation only." },
    { key: "transitionIntensity", group: "crt", label: "Overall CRT Intensity", unit: "", min: 0.20, max: 1.00, step: 0.05, defaultValue: 0.85, mode: "live", rendererScope: "CRT Gateway", description: "Master intensity scale for scanlines, glow, and displacement.", visualEffect: "Allows dialing the CRT metaphor from subtle to pronounced.", convergenceImpact: "Suppressed automatically in Reduced Motion." }
  ];

  function buildMap(list) {
    var m = {};
    for (var i = 0; i < list.length; i++) m[list[i].key] = list[i];
    return m;
  }

  var ARTISTIC_MAP = buildMap(ARTISTIC_SPEC);
  var PHYSICAL_MAP = buildMap(PHYSICAL_SPEC);
  var CRT_MAP = buildMap(CRT_SPEC);

  function sanitizeGroup(specList, specMap, input, groupLabel) {
    var src = input && typeof input === "object" ? input : {};
    var clean = {};
    var warnings = [];
    for (var i = 0; i < specList.length; i++) {
      var spec = specList[i];
      var raw = src[spec.key];
      if (raw === undefined || raw === null) {
        clean[spec.key] = spec.defaultValue;
        continue;
      }
      var num = Number(raw);
      if (!Number.isFinite(num)) {
        clean[spec.key] = spec.defaultValue;
        warnings.push("[" + groupLabel + "] Non-finite '" + spec.key + "' reset to " + spec.defaultValue + ".");
        continue;
      }
      var clamped = Math.max(spec.min, Math.min(spec.max, num));
      if (clamped !== num) {
        warnings.push("[" + groupLabel + "] '" + spec.key + "' (" + num + ") clamped to [" + spec.min + ", " + spec.max + "].");
      }
      clean[spec.key] = Number(clamped.toFixed(4));
    }
    var keys = Object.keys(src);
    for (var k = 0; k < keys.length; k++) {
      var sk = keys[k];
      if (!specMap[sk]) {
        if (HARDWARE_KEYS.indexOf(sk) !== -1) {
          warnings.push("Hardware setting '" + sk + "' ignored (presets are hardware-independent).");
        } else {
          warnings.push("[" + groupLabel + "] Unknown key '" + sk + "' ignored.");
        }
      }
    }
    return { params: clean, warnings: warnings };
  }

  function sanitizeArtistic(input) { return sanitizeGroup(ARTISTIC_SPEC, ARTISTIC_MAP, input, "artistic"); }
  function sanitizePhysical(input) { return sanitizeGroup(PHYSICAL_SPEC, PHYSICAL_MAP, input, "physical"); }
  function sanitizeCrt(input) { return sanitizeGroup(CRT_SPEC, CRT_MAP, input, "crt"); }

  // Exact V4 approved built-in presets (preserved byte-for-byte in parameter values)
  var BUILTIN_PRESETS = [
    {
      id: "concord",
      name: "Preset A — Concord",
      shortName: "Concord",
      inspiration: "Track 4 — Concord: mathematical symmetry, disciplined trajectories, cool blue-white illumination & fine gold.",
      params: sanitizeArtistic({
        simSpeed: 0.72, fragImpulse: 0.72, turbulence: 0.34, vortexStrength: 0.24,
        flowScale: 4.60, flowSpeed: 0.65, targetAttraction: 1.35, damping: 1.18, momentum: 0.90,
        waveSpeed: 1.20, releaseVariation: 0.02, fluidPhase: 0.85, clusterScale: 0.95,
        rgbSeparation: 0.22, rgbPersistence: 0.65, goldIntensity: 1.05, concordIntensity: 1.38,
        emberIntensity: 0.12, glowLuminosity: 0.95, colorVariation: 0.08
      }).params
    },
    {
      id: "beyond-interpretation",
      name: "Preset B — Beyond Interpretation (Approved Default)",
      shortName: "Beyond Interpretation",
      inspiration: "Track 6 — Beyond Interpretation (HUMAN Approved V4 Reference): expressive organic currents, tasteful RGB separation, warm Human Ember interrupting machine order.",
      params: sanitizeArtistic({
        simSpeed: 0.65, fragImpulse: 1.15, turbulence: 1.25, vortexStrength: 0.88,
        flowScale: 6.20, flowSpeed: 0.95, targetAttraction: 1.00, damping: 1.00, momentum: 1.00,
        waveSpeed: 1.00, releaseVariation: 0.06, fluidPhase: 1.25, clusterScale: 1.05,
        rgbSeparation: 0.66, rgbPersistence: 1.15, goldIntensity: 1.10, concordIntensity: 1.00,
        emberIntensity: 1.10, glowLuminosity: 1.02, colorVariation: 0.18
      }).params
    },
    {
      id: "archival-matter",
      name: "Preset C — Archival Matter",
      shortName: "Archival Matter",
      inspiration: "Track 5 — Keeping The Records: Keeper's archival discs, rich Archive Gold, elegant circular reconstruction, restrained RGB.",
      params: sanitizeArtistic({
        simSpeed: 0.58, fragImpulse: 0.90, turbulence: 0.68, vortexStrength: 1.12,
        flowScale: 4.80, flowSpeed: 0.72, targetAttraction: 1.08, damping: 1.12, momentum: 1.15,
        waveSpeed: 0.88, releaseVariation: 0.04, fluidPhase: 1.35, clusterScale: 0.92,
        rgbSeparation: 0.34, rgbPersistence: 0.85, goldIntensity: 1.48, concordIntensity: 0.86,
        emberIntensity: 0.36, glowLuminosity: 1.04, colorVariation: 0.14
      }).params
    },
    {
      id: "local-modification",
      name: "Preset D — Local Modification",
      shortName: "Local Modification",
      inspiration: "Track 7 — Exceeded Standing: stronger local impulses, asymmetric counter-current, Human Ember highlights, unregistered DAJ engineering.",
      params: sanitizeArtistic({
        simSpeed: 0.78, fragImpulse: 1.55, turbulence: 1.55, vortexStrength: -0.96,
        flowScale: 7.80, flowSpeed: 1.35, targetAttraction: 0.94, damping: 0.90, momentum: 1.08,
        waveSpeed: 1.15, releaseVariation: 0.12, fluidPhase: 1.30, clusterScale: 1.20,
        rgbSeparation: 0.82, rgbPersistence: 1.35, goldIntensity: 0.95, concordIntensity: 0.82,
        emberIntensity: 1.52, glowLuminosity: 1.08, colorVariation: 0.34
      }).params
    }
  ];

  function getBuiltinPreset(id) {
    for (var i = 0; i < BUILTIN_PRESETS.length; i++) {
      if (BUILTIN_PRESETS[i].id === id) {
        return {
          id: BUILTIN_PRESETS[i].id,
          name: BUILTIN_PRESETS[i].name,
          shortName: BUILTIN_PRESETS[i].shortName,
          inspiration: BUILTIN_PRESETS[i].inspiration,
          params: Object.assign({}, BUILTIN_PRESETS[i].params)
        };
      }
    }
    return null;
  }

  function exportPresetJson(name, notes, artisticParams, physicalParams, crtParams) {
    var payload = {
      schema: SCHEMA_V5,
      name: String(name || "Untitled DAJ V5 Preset").slice(0, 80),
      notes: String(notes || "Exported from Digital Matter Laboratory V5 (hardware-independent).").slice(0, 240),
      params: sanitizeArtistic(artisticParams).params,
      physical: sanitizePhysical(physicalParams).params,
      crt: sanitizeCrt(crtParams).params
    };
    return JSON.stringify(payload, null, 2);
  }

  function validateAndParsePresetJson(jsonText) {
    if (typeof jsonText !== "string" || !jsonText.trim()) {
      return { ok: false, errors: ["Preset JSON input is empty."], warnings: [], preset: null };
    }
    if (jsonText.length > 49152) {
      return { ok: false, errors: ["Preset JSON exceeds safe 48 KB limit."], warnings: [], preset: null };
    }
    var parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      return { ok: false, errors: ["Invalid JSON syntax: " + err.message], warnings: [], preset: null };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, errors: ["Preset root must be a JSON object."], warnings: [], preset: null };
    }
    var isV5 = parsed.schema === SCHEMA_V5;
    var isV4 = parsed.schema === SCHEMA_V4;
    if (!isV5 && !isV4) {
      return {
        ok: false,
        errors: ["Unsupported preset schema '" + String(parsed.schema) + "'. Expected '" + SCHEMA_V5 + "' or '" + SCHEMA_V4 + "'."],
        warnings: [],
        preset: null
      };
    }
    if (!parsed.params || typeof parsed.params !== "object" || Array.isArray(parsed.params)) {
      return { ok: false, errors: ["Preset must contain a 'params' object."], warnings: [], preset: null };
    }

    var artRes = sanitizeArtistic(parsed.params);
    var physRes = parsed.physical ? sanitizePhysical(parsed.physical) : { params: sanitizePhysical({}).params, warnings: [] };
    var crtRes = parsed.crt ? sanitizeCrt(parsed.crt) : { params: sanitizeCrt({}).params, warnings: [] };
    var warnings = artRes.warnings.concat(physRes.warnings, crtRes.warnings);
    if (isV4) warnings.push("Imported backward-compatible V4 preset; physical & CRT groups set to conservative V5 defaults.");

    var safeName = typeof parsed.name === "string" && parsed.name.trim()
      ? parsed.name.trim().slice(0, 80)
      : "Imported Preset";
    var safeNotes = typeof parsed.notes === "string" ? parsed.notes.trim().slice(0, 240) : "";

    return {
      ok: true,
      errors: [],
      warnings: warnings,
      sourceSchema: parsed.schema,
      preset: {
        id: "imported-" + safeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24),
        name: safeName,
        shortName: safeName,
        inspiration: safeNotes || "Imported validated JSON preset.",
        params: artRes.params,
        physical: physRes.params,
        crt: crtRes.params
      }
    };
  }

  root.DigitalMatterPresetsV5 = {
    SCHEMA: SCHEMA_V5,
    SCHEMA_V4: SCHEMA_V4,
    ARTISTIC_SPEC: ARTISTIC_SPEC,
    PHYSICAL_SPEC: PHYSICAL_SPEC,
    CRT_SPEC: CRT_SPEC,
    BUILTIN_PRESETS: BUILTIN_PRESETS,
    getDefaultArtistic: function () { return sanitizeArtistic({}).params; },
    getDefaultPhysical: function () { return sanitizePhysical({}).params; },
    getDefaultCrt: function () { return sanitizeCrt({}).params; },
    getBuiltinPreset: getBuiltinPreset,
    sanitizeArtistic: sanitizeArtistic,
    sanitizePhysical: sanitizePhysical,
    sanitizeCrt: sanitizeCrt,
    exportPresetJson: exportPresetJson,
    validateAndParsePresetJson: validateAndParsePresetJson
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
