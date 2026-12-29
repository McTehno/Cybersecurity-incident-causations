import { Color, ShaderMaterial } from 'three'

// Sphere normals derived from position keep lighting continuous across borders.
export function surface(base: string, rim: string, water = false) {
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
        vec3 lightDir = normalize(vec3(-0.65, 0.8, 0.85));
        float diffuse = max(dot(n, lightDir), 0.0);
        float edge = 1.0 - clamp(dot(n, viewDir), 0.0, 1.0);
        vec3 color = baseColor * (0.28 + 0.91 * diffuse);
        if (water) {
          vec3 halfDir = normalize(lightDir + viewDir);
          color += rimColor * 0.16 * pow(max(dot(n, halfDir), 0.0), 28.0);
        }
        color += rimColor * 0.48 * pow(edge, 3.0);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}
