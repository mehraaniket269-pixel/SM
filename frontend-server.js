const express = require('express');
const path = require('path');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = 5000;

// Serve static HTML files
app.use(express.static('.'));

// Proxy API calls to backend
app.use('/api', createProxyMiddleware({
  target: 'http://localhost:3001',
  changeOrigin: true,
  pathRewrite: {
    '^/api': '/api'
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
  console.log('\n🌐 ===== BondFlow Pro Frontend Started =====');
  console.log(`🖥️  Frontend: http://0.0.0.0:${PORT}`);
  console.log(`📱 Dashboard: http://0.0.0.0:${PORT}/dashboard`);
  console.log(`🎮 Interactive: http://0.0.0.0:${PORT}/interactive`);
  console.log(`🚀 Demo Ready: http://0.0.0.0:${PORT}/hackathon`);
  console.log('=============================================\n');
});