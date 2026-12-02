// pm2 process file for a single EC2 box. Start with:  pm2 start deploy/ecosystem.config.cjs
// Run `npm install && npm run build` first. Secrets come from the environment / an env file, not from this file.
module.exports = {
  apps: [
    {
      name: 'hearby',
      cwd: __dirname + '/../apps/server',
      script: 'dist/index.js',
      node_args: '--import ./register.js', // loads apps/server/.env via dotenv
      // One process: the in-memory realtime hub is per-process. Use REDIS_URL before raising instances.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: 47100,
        // DATABASE_URL, REDIS_URL, JWT_SECRET, CORS_ORIGIN: set in apps/server/.env (see .env.example)
      },
    },
  ],
};
