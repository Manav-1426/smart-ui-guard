import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const arg = process.argv[2] ?? 'all';
const targets = arg === 'all' ? ['chrome', 'firefox'] : [arg];

for (const target of targets) {
  if (target !== 'chrome' && target !== 'firefox') {
    throw new Error(`Unsupported build target: ${target}. Expected chrome, firefox, or all.`);
  }
}

const iconCheck = resolve(process.cwd(), 'public/icons/icon-128.png');
if (!existsSync(iconCheck)) {
  execSync('node scripts/generate-icons.mjs', { stdio: 'inherit' });
}

for (const target of targets) {
  console.log(`\n=== Building ${target} ===`);
  const env = { ...process.env, BUILD_TARGET: target };

  execSync('npx vite build --config vite.config.ts', { stdio: 'inherit', env });
  execSync('npx vite build --config vite.content.config.ts', { stdio: 'inherit', env });
  execSync('npx vite build --config vite.background.config.ts', { stdio: 'inherit', env });

  const outDir = resolve(process.cwd(), `dist/${target}`);
  mkdirSync(resolve(outDir, 'icons'), { recursive: true });
  cpSync(resolve(process.cwd(), `public/manifest.${target}.json`), resolve(outDir, 'manifest.json'));
  cpSync(resolve(process.cwd(), 'public/icons'), resolve(outDir, 'icons'), { recursive: true });
  console.log(`Built dist/${target}/ successfully.`);
}
