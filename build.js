#!/usr/bin/env node

// Build script for StatChasers Verify Bot
// This script builds the React frontend using Vite

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

console.log('🔨 Building StatChasers Verify Bot for deployment...');

// Run vite build to compile the React frontend
const buildProcess = spawn('npx', ['vite', 'build'], {
  stdio: 'inherit',
  cwd: __dirname,
  env: {
    ...process.env,
    NODE_ENV: 'production'
  }
});

buildProcess.on('error', (error) => {
  console.error('❌ Build failed:', error);
  process.exit(1);
});

buildProcess.on('exit', (code) => {
  if (code === 0) {
    console.log('✅ Build completed successfully!');
    console.log('📦 Frontend built to dist/public/');
  } else {
    console.error(`❌ Build failed with exit code ${code}`);
    process.exit(code);
  }
});