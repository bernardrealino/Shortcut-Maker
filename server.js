const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');

const app = express();
const PORT = 3474;
const CONFIG_PATH = path.join(__dirname, 'config.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Get config
app.get('/api/config', (req, res) => {
  try {
    const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    res.json(config);
  } catch (e) {
    res.json({ workspaces: [] });
  }
});

// Save config
app.post('/api/config', (req, res) => {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(req.body, null, 2), 'utf8');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Launch a workspace
app.post('/api/launch/:workspaceId', (req, res) => {
  try {
    const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    const workspace = config.workspaces.find(w => w.id === req.params.workspaceId);
    if (!workspace) {
      return res.status(404).json({ success: false, error: 'Workspace not found' });
    }

    const appsJson = JSON.stringify(workspace.apps).replace(/'/g, "''");
    const scriptPath = path.join(__dirname, 'scripts', 'Launch.ps1');

    const psArgs = [
      '-NoProfile',
      '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath,
      '-AppsJson', appsJson
    ];

    const child = spawn('powershell.exe', psArgs, {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();

    res.json({ success: true, message: `Launching workspace: ${workspace.name}` });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n✅ Shortcut Maker server running at http://localhost:${PORT}`);
  console.log(`   Open the URL above in your browser to configure your workspaces.\n`);
  // Auto-open browser
  exec(`start http://localhost:${PORT}`);
});
