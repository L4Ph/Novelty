struct Camera {
  size: vec2<f32>,
  pad: vec2<f32>,
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var atlas: texture_2d<f32>;

struct GlyphIn {
  @location(0) rect: vec4<f32>,
  @location(1) uv: vec4<f32>,
  @location(2) color: vec4<f32>,
};

struct RectIn {
  @location(0) rect: vec4<f32>,
  @location(1) radius: f32,
  @location(2) color: vec4<f32>,
};

struct GlyphOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) texel: vec2<f32>,
  @location(1) color: vec4<f32>,
};

struct RectOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) size: vec2<f32>,
  @location(2) radius: f32,
  @location(3) color: vec4<f32>,
};

const CORNERS = array<vec2<f32>, 6>(
  vec2<f32>(0.0, 0.0),
  vec2<f32>(1.0, 0.0),
  vec2<f32>(0.0, 1.0),
  vec2<f32>(0.0, 1.0),
  vec2<f32>(1.0, 0.0),
  vec2<f32>(1.0, 1.0),
);

fn to_ndc(px: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(px.x / camera.size.x * 2.0 - 1.0, 1.0 - px.y / camera.size.y * 2.0);
}

@vertex
fn vs_glyph(@builtin(vertex_index) vi: u32, inst: GlyphIn) -> GlyphOut {
  let c = CORNERS[vi];
  let px = mix(inst.rect.xy, inst.rect.zw, c);
  var out: GlyphOut;
  out.pos = vec4<f32>(to_ndc(px), 0.0, 1.0);
  out.texel = mix(inst.uv.xy, inst.uv.zw, c);
  out.color = inst.color;
  return out;
}

@fragment
fn fs_glyph(in: GlyphOut) -> @location(0) vec4<f32> {
  let bounds = vec2<i32>(textureDimensions(atlas));
  let t = clamp(vec2<i32>(floor(in.texel)), vec2<i32>(0), bounds - vec2<i32>(1));
  let mask = textureLoad(atlas, t, 0).r;
  return vec4<f32>(in.color.rgb, in.color.a * mask);
}

@vertex
fn vs_rect(@builtin(vertex_index) vi: u32, inst: RectIn) -> RectOut {
  let c = CORNERS[vi];
  let px = mix(inst.rect.xy, inst.rect.zw, c);
  let size = inst.rect.zw - inst.rect.xy;
  var out: RectOut;
  out.pos = vec4<f32>(to_ndc(px), 0.0, 1.0);
  out.local = c * size;
  out.size = size;
  out.radius = inst.radius;
  out.color = inst.color;
  return out;
}

fn sd_round_rect(p: vec2<f32>, half: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - half + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

@fragment
fn fs_rect(in: RectOut) -> @location(0) vec4<f32> {
  let p = in.local - in.size * 0.5;
  let d = sd_round_rect(p, in.size * 0.5, min(in.radius, min(in.size.x, in.size.y) * 0.5));
  let aa = clamp(0.5 - d, 0.0, 1.0);
  return vec4<f32>(in.color.rgb, in.color.a * aa);
}
