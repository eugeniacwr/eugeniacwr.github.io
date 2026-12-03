struct Params { time: f32, width: f32, reach: f32, ledge: f32 }
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var scene_tex: texture_2d<f32>;
@group(0) @binding(2) var scene_samp: sampler;

fn ripple(x: f32, d: f32, t: f32) -> vec2f {
  let row = 1.0 / (d + 0.16);
  let a = sin(row * 13.0 + t * 1.15 + x * 5.0);
  let b = sin(row * 29.0 - t * 1.7 + x * 11.0);
  let c = sin(d * 70.0 - t * 2.1 + x * 3.0 + a);
  return vec2f(a * 0.5 + b * 0.35 + c * 0.45, c * 0.6 + b * 0.4);
}

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let d = uv.y;
  let t = params.time;
  let px = 1.0 / params.width;
  let x = uv.x * params.width / 900.0;
  let r = ripple(x, d, t);
  let sx = uv.x + r.x * px * mix(1.0, 11.0, d);
  let sy = d + r.y * mix(0.004, 0.028, d);
  var sum = vec3f(0.0);
  var lights = vec3f(0.0);
  var weight = 0.0;
  for (var i = -4; i <= 4; i++) {
    let k = f32(i) / 4.0;
    let w = 1.0 - abs(k) * 0.7;
    let p = vec2f(sx, clamp(1.0 - (sy - k * (0.006 + d * 0.05)) * params.reach, 0.0, 0.998));
    let q = vec2f(sx, params.ledge * clamp(0.97 - d * 0.82 + k * 0.1 + r.y * 0.02, 0.02, 0.97));
    lights += textureSampleLevel(scene_tex, scene_samp, q, 0.0).rgb * w;
    sum += textureSampleLevel(scene_tex, scene_samp, p, 0.0).rgb * w;
    weight += w;
  }
  let night = vec3f(0.0706, 0.0824, 0.1176);
  let swell = cos(d * 30.0 - t * 0.8 + sin(x * 4.2 + t * 0.4) * 1.1 + sin(x * 9.7 - t * 0.3) * 0.6 + x * 1.4);
  let crest = (1.0 + r.y * 0.12) * (1.0 - 0.46 * smoothstep(-0.2, 1.0, swell));
  let fade = 0.92 * (1.0 - smoothstep(0.3, 0.98, d));
  let towers = max(lights / weight - vec3f(0.12, 0.1, 0.16), vec3f(0.0)) * 1.15;
  let col = mix(night, sum / weight * crest + towers * crest, fade);
  return vec4f(col, 1.0);
}
