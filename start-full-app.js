const express = require('express');
const path = require('path');
const { spawn } = require('child_process');
const { createProxyMiddleware } = require('http-proxy-middleware');

// Start backend server
console.log('🔄 Starting BondFlow Pro Backend Server...');
const backend = spawn('npm', ['run', 'dev'], {
  stdio: 'pipe',
  env: { ...process.env, PORT: '3001' }
});

backend.stdout.on('data', (data) => {
  console.log(`[Backend] ${data}`);
});

backend.stderr.on('data', (data) => {
  console.error(`[Backend Error] ${data}`);
});

// Wait for backend to start, then start frontend
setTimeout(() => {
  console.log('🌐 Starting BondFlow Pro Frontend Server...');
  
  const app = express();
  const PORT = 5000;

  // Serve static HTML files
  app.use(express.static('.'));

  // Proxy API calls to backend - handle both /api/v1 and /v1 patterns
  app.use('/api', createProxyMiddleware({
    target: 'http://localhost:3001',
    changeOrigin: true,
    pathRewrite: {
      '^/api': '/api'
    },
    onError: (err, req, res) => {
      console.error('Proxy error:', err.message);
      res.status(500).json({ error: 'Backend connection failed' });
    }
  }));

  app.use('/v1', createProxyMiddleware({
    target: 'http://localhost:3001',
    changeOrigin: true,
    pathRewrite: {
      '^/v1': '/api/v1'
    },
    onError: (err, req, res) => {
      console.error('Proxy error:', err.message);
      res.status(500).json({ error: 'Backend connection failed' });
    }
  }));

  // Serve the main application
  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'bondflow-pro-complete.html'));
  });

  // Serve other demo pages
  app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'bondflow-dashboard.html'));
  });

  app.get('/interactive', (req, res) => {
    res.sendFile(path.join(__dirname, 'bondflow-interactive.html'));
  });

  app.get('/hackathon', (req, res) => {
    res.sendFile(path.join(__dirname, 'bondflow-hackathon-ready.html'));
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log('\n🚀 ===== BondFlow Pro Platform Started =====');
    console.log(`🖥️  Frontend: http://0.0.0.0:${PORT}`);
    console.log(`📡 Backend API: http://localhost:3001`);
    console.log(`📱 Dashboard: http://0.0.0.0:${PORT}/dashboard`);
    console.log(`🎮 Interactive: http://0.0.0.0:${PORT}/interactive`);
    console.log(`🚀 Demo Ready: http://0.0.0.0:${PORT}/hackathon`);
    console.log('===============================================\n');
  });
}, 5000); // Wait 5 seconds for backend to start