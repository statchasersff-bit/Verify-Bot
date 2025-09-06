// Start the TypeScript development server using tsx
import { spawn } from 'child_process';

const PORT = process.env.PORT || 3000;
console.log(`Web server running on port ${PORT}`);
console.log(`Visit: http://localhost:${PORT}`);

// Start the TypeScript development server
const child = spawn('npx', ['tsx', 'dev.ts'], {
  stdio: 'inherit',
  env: process.env
});

child.on('error', (error) => {
  console.error('Failed to start development server:', error);
  process.exit(1);
});

child.on('exit', (code) => {
  if (code !== 0) {
    console.error(`Development server exited with code ${code}`);
    process.exit(code);
  }
});