const esbuild = require('esbuild');

esbuild.build({
  entryPoints: ['src/app.js'],
  bundle: true,
  outfile: 'src/bundle.js',
  format: 'iife',
  platform: 'browser',
  target: 'chrome110',
  minify: false,
  sourcemap: true,
}).then(() => {
  console.log('Build complete: src/bundle.js');
}).catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
