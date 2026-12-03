import { readFileSync } from 'node:fs';
import { prepareShader } from '@vgpu/wgsl/prepare';
import { build } from 'esbuild';

const preparedShaders = {
  name: 'prepared-shaders',
  setup({ onLoad }) {
    onLoad({ filter: /\.wgsl$/ }, ({ path }) => ({
      contents: JSON.stringify(prepareShader(readFileSync(path, 'utf8'))),
      loader: 'json',
    }));
  },
};

const licence = readFileSync('node_modules/vgpu/LICENSE', 'utf8');

await build({
  entryPoints: ['src/gpu-water.js'],
  outfile: 'assets/gpu-water.js',
  bundle: true,
  minify: true,
  target: 'es2022',
  plugins: [preparedShaders],
  banner: { js: `/* Built from src/ by: npm run build */\n/*\nIncludes vgpu, @vgpu/core and @vgpu/wgsl\n\n${licence}*/` },
});
