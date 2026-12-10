module.exports = {
  apps: [
    {
      name: 'atennto',
      script: 'server/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      kill_timeout: 5000,
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      out_file: './logs/atennto-out.log',
      error_file: './logs/atennto-error.log',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
    },
  ],
};
