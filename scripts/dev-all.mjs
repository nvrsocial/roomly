import { spawn } from 'node:child_process';

const procs = [
  { name: 'api', cmd: 'node', args: ['services/dev-api/src/server.mjs'] },
  { name: 'participant', cmd: 'npm', args: ['--workspace=apps/participant', 'run', 'dev'], shell: true },
  { name: 'studio', cmd: 'npm', args: ['--workspace=apps/studio', 'run', 'dev'], shell: true },
];

const children = procs.map((p) => {
  const child = spawn(p.cmd, p.args, {
    stdio: 'inherit',
    shell: Boolean(p.shell),
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${p.name}] exited with code ${code}`);
    }
  });
  return child;
});

function shutdown() {
  for (const child of children) {
    child.kill();
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
