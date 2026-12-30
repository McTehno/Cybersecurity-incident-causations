import { Color, ShaderMaterial } from 'three'

/**
 * Creates a custom Three.js ShaderMaterial using spherical position normals
 * instead of per-polygon face normals. That keeps lighting perfectly smooth
 * across borders even when individual countries are slightly elevated.
 *
 * Lighting weights are intentionally calibrated so choropleth colors remain
 * faithful and vibrant on lecture-hall projectors while preserving clear 3D
 * curvature and the subtle Fresnel rim glow matching the slide deck.
 */
export function createSurfaceMaterial(base: string, rim: string, water = false): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      baseColor: { value: new Color(base) },
      rimColor: { value: new Color(rim) },
      water: { value: water },
    },
    vertexShader: `
      varying vec3 radial;
      varying vec3 eye;
      void main() {
        vec4 pos = modelViewMatrix * vec4(position, 1.0);
        // Normalize radial direction from origin so flat cap triangles share
        // the true sphere normal at every vertex.
        radial = normalMatrix * position;
        eye = -pos.xyz;
        gl_Position = projectionMatrix * pos;
      }
    `,
    fragmentShader: `
      uniform vec3 baseColor;
      uniform vec3 rimColor;
      uniform bool water;
      varying vec3 radial;
      varying vec3 eye;
      void main() {
        vec3 n = normalize(radial);
        vec3 viewDir = normalize(eye);
        vec3 lightDir = normalize(vec3(-0.62, 0.78, 0.85));
        float diffuse = max(dot(n, lightDir), 0.0);
        float edge = 1.0 - clamp(dot(n, viewDir), 0.0, 1.0);

        // Calibrated ambient + diffuse keeps each choropleth hue crisp and
        // distinct across the sphere without washing dark buckets into black.
        vec3 color = baseColor * (0.48 + 0.62 * diffuse);

        if (water) {
          // Subtle ocean specular sheen and pronounced Fresnel atmosphere rim.
          vec3 halfDir = normalize(lightDir + viewDir);
          color += rimColor * 0.14 * pow(max(dot(n, halfDir), 0.0), 30.0);
          color += rimColor * 0.48 * pow(edge, 3.0);
        } else {
          // restrained land rim prevents the purple atmosphere tint from
          // blending distinct cobalt/blue/magenta/coral/gold buckets together.
          color += rimColor * 0.14 * pow(edge, 3.4);
        }

        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}
