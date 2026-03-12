// ============================================================
// STATE
// ============================================================
let config = { workspaces: [] };
let activeWorkspaceId = null;
let editingAppId = null; // null = new app

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
    await loadConfig();
    renderSidebar();
    bindEvents();
});

// ============================================================
// CONFIG API
// ============================================================
async function loadConfig() {
    try {
        const res = await fetch('/api/config');
        config = await res.json();
        if (!config.workspaces) config.workspaces = [];
    } catch (e) {
        config = { workspaces: [] };
    }
}

async function saveConfig() {
    try {
        await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });
    } catch (e) {
        showToast('Failed to save config', 'error');
    }
}

// ============================================================
// RENDER
// ============================================================
function renderSidebar() {
    const nav = document.getElementById('workspaceNav');
    nav.innerHTML = '';

    if (config.workspaces.length === 0) {
        nav.innerHTML = '<div style="padding:10px 8px;font-size:12px;color:var(--text-3);text-align:center">No workspaces yet</div>';
    }

    config.workspaces.forEach(ws => {
        const item = document.createElement('div');
        item.className = 'workspace-item' + (ws.id === activeWorkspaceId ? ' active' : '');
        item.dataset.id = ws.id;
        item.innerHTML = `<span class="workspace-item-icon">📁</span><span>${ws.name}</span>`;
        item.addEventListener('click', () => selectWorkspace(ws.id));
        nav.appendChild(item);
    });
}

function renderWorkspace() {
    const ws = getActiveWorkspace();
    if (!ws) {
        document.getElementById('emptyState').classList.remove('hidden');
        document.getElementById('workspaceView').classList.add('hidden');
        return;
    }

    document.getElementById('emptyState').classList.add('hidden');
    document.getElementById('workspaceView').classList.remove('hidden');
    document.getElementById('workspaceName').value = ws.name;

    renderApps(ws);
}

function renderApps(ws) {
    const grid = document.getElementById('appGrid');
    const noApps = document.getElementById('noApps');
    grid.innerHTML = '';

    if (!ws.apps || ws.apps.length === 0) {
        noApps.classList.remove('hidden');
        return;
    }
    noApps.classList.add('hidden');

    ws.apps.forEach((app, idx) => {
        const card = document.createElement('div');
        card.className = 'app-card';
        card.dataset.id = app.id;
        card.innerHTML = `
      <div class="app-card-header">
        <div class="app-card-name">
          <span class="app-number">${idx + 1}</span>
          ${app.name}
        </div>
        <div class="app-card-actions">
          <button class="btn btn-ghost btn-icon btn-sm edit-app-btn" data-id="${app.id}" title="Edit">✏️</button>
          <button class="btn btn-ghost btn-icon btn-sm btn-danger delete-app-btn" data-id="${app.id}" title="Remove">✕</button>
        </div>
      </div>
      <div class="app-card-meta">
        <div class="app-meta-row">
          <code title="${app.path}">${truncatePath(app.path)}</code>
        </div>
        <div class="app-meta-row" style="gap:6px;flex-wrap:wrap">
          <span class="app-badge monitor">🖥️ Monitor ${app.monitor}</span>
          <span class="app-badge position">${positionLabel(app.position)}</span>
          <span class="app-badge">⏱ ${app.delay || 3000}ms</span>
        </div>
      </div>
    `;

        card.querySelector('.edit-app-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            openAppModal(app.id);
        });
        card.querySelector('.delete-app-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            deleteApp(app.id);
        });

        grid.appendChild(card);
    });
}

// ============================================================
// WORKSPACE ACTIONS
// ============================================================
function selectWorkspace(id) {
    activeWorkspaceId = id;
    renderSidebar();
    renderWorkspace();
}

function getActiveWorkspace() {
    return config.workspaces.find(w => w.id === activeWorkspaceId) || null;
}

function createWorkspace(name) {
    const ws = {
        id: 'ws-' + Date.now(),
        name: name.trim() || 'New Workspace',
        apps: []
    };
    config.workspaces.push(ws);
    saveConfig();
    activeWorkspaceId = ws.id;
    renderSidebar();
    renderWorkspace();
}

function deleteWorkspace() {
    if (!activeWorkspaceId) return;
    if (!confirm('Delete this workspace?')) return;
    config.workspaces = config.workspaces.filter(w => w.id !== activeWorkspaceId);
    activeWorkspaceId = config.workspaces.length > 0 ? config.workspaces[0].id : null;
    saveConfig();
    renderSidebar();
    renderWorkspace();
    showToast('Workspace deleted', 'info');
}

// ============================================================
// APP ACTIONS
// ============================================================
function openAppModal(appId = null) {
    editingAppId = appId;
    const ws = getActiveWorkspace();
    const modal = document.getElementById('appModal');
    const overlay = document.getElementById('modalOverlay');

    if (appId && ws) {
        const app = ws.apps.find(a => a.id === appId);
        if (app) {
            document.getElementById('modalTitle').textContent = 'Edit Application';
            document.getElementById('appName').value = app.name;
            document.getElementById('appPath').value = app.path;
            document.getElementById('appArgs').value = app.args || '';
            document.getElementById('appMonitor').value = app.monitor || 1;
            document.getElementById('appPosition').value = app.position || 'full';
            document.getElementById('appDelay').value = app.delay || 3000;
        }
    } else {
        document.getElementById('modalTitle').textContent = 'Add Application';
        document.getElementById('appName').value = '';
        document.getElementById('appPath').value = '';
        document.getElementById('appArgs').value = '';
        document.getElementById('appMonitor').value = '1';
        document.getElementById('appPosition').value = 'full';
        document.getElementById('appDelay').value = '3000';
    }

    updatePositionPreview();
    overlay.classList.remove('hidden');
}

function closeAppModal() {
    document.getElementById('modalOverlay').classList.add('hidden');
    editingAppId = null;
}

function saveApp() {
    const name = document.getElementById('appName').value.trim();
    const path = document.getElementById('appPath').value.trim();
    const args = document.getElementById('appArgs').value.trim();
    const monitor = parseInt(document.getElementById('appMonitor').value) || 1;
    const position = document.getElementById('appPosition').value;
    const delay = parseInt(document.getElementById('appDelay').value) || 3000;

    if (!name) { showToast('Please enter an app name', 'error'); return; }
    if (!path) { showToast('Please enter the executable path', 'error'); return; }

    const ws = getActiveWorkspace();
    if (!ws) return;

    if (editingAppId) {
        const app = ws.apps.find(a => a.id === editingAppId);
        if (app) {
            app.name = name; app.path = path; app.args = args;
            app.monitor = monitor; app.position = position; app.delay = delay;
        }
    } else {
        ws.apps.push({
            id: 'app-' + Date.now(),
            name, path, args, monitor, position, delay
        });
    }

    saveConfig();
    renderApps(ws);
    closeAppModal();
    showToast(editingAppId ? 'App updated!' : 'App added!', 'success');
}

function deleteApp(appId) {
    const ws = getActiveWorkspace();
    if (!ws) return;
    ws.apps = ws.apps.filter(a => a.id !== appId);
    saveConfig();
    renderApps(ws);
    showToast('App removed', 'info');
}

// ============================================================
// LAUNCH
// ============================================================
async function launchWorkspace() {
    if (!activeWorkspaceId) return;

    // Save workspace name before launching
    const ws = getActiveWorkspace();
    if (!ws) return;
    ws.name = document.getElementById('workspaceName').value.trim() || ws.name;
    await saveConfig();

    const btn = document.getElementById('launchBtn');
    btn.classList.add('loading');
    btn.innerHTML = '<span>⏳</span> <span>Launching...</span>';

    try {
        const res = await fetch(`/api/launch/${activeWorkspaceId}`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
            showToast('🚀 ' + data.message, 'success');
        } else {
            showToast('Error: ' + data.error, 'error');
        }
    } catch (e) {
        showToast('Could not reach server', 'error');
    }

    setTimeout(() => {
        btn.classList.remove('loading');
        btn.innerHTML = '<span class="launch-icon">▶</span><span>Launch</span>';
    }, 2500);
}

// ============================================================
// POSITION PREVIEW
// ============================================================
function updatePositionPreview() {
    const position = document.getElementById('appPosition').value;
    const h = document.getElementById('positionHighlight');
    const label = document.getElementById('positionLabel');

    const positions = {
        'full': { top: '0%', left: '0%', width: '100%', height: '100%', label: 'Full Screen' },
        'left': { top: '0%', left: '0%', width: '50%', height: '100%', label: 'Left Half' },
        'right': { top: '0%', left: '50%', width: '50%', height: '100%', label: 'Right Half' },
        'top': { top: '0%', left: '0%', width: '100%', height: '50%', label: 'Top Half' },
        'bottom': { top: '50%', left: '0%', width: '100%', height: '50%', label: 'Bottom Half' },
        'top-left': { top: '0%', left: '0%', width: '50%', height: '50%', label: 'Top-Left Quarter' },
        'top-right': { top: '0%', left: '50%', width: '50%', height: '50%', label: 'Top-Right Quarter' },
        'bottom-left': { top: '50%', left: '0%', width: '50%', height: '50%', label: 'Bottom-Left Quarter' },
        'bottom-right': { top: '50%', left: '50%', width: '50%', height: '50%', label: 'Bottom-Right Quarter' },
    };

    const p = positions[position] || positions['full'];
    h.style.top = p.top;
    h.style.left = p.left;
    h.style.width = p.width;
    h.style.height = p.height;
    label.textContent = p.label;
}

// ============================================================
// WORKSPACE NAME MODAL
// ============================================================
function openWsModal() {
    document.getElementById('wsModalName').value = '';
    document.getElementById('wsModalOverlay').classList.remove('hidden');
    setTimeout(() => document.getElementById('wsModalName').focus(), 100);
}

function closeWsModal() {
    document.getElementById('wsModalOverlay').classList.add('hidden');
}

// ============================================================
// TOAST
// ============================================================
function showToast(msg, type = 'info') {
    const container = document.getElementById('toastContainer');
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.style.opacity = '0', 3000);
    setTimeout(() => toast.remove(), 3300);
}

// ============================================================
// HELPERS
// ============================================================
function truncatePath(p) {
    if (!p) return '';
    if (p.length <= 42) return p;
    return '...' + p.slice(-39);
}

function positionLabel(pos) {
    const map = {
        'full': '⬛ Full',
        'left': '◧ Left Half',
        'right': '◨ Right Half',
        'top': '⬒ Top Half',
        'bottom': '⬓ Bottom Half',
        'top-left': '◰ Top-Left',
        'top-right': '◱ Top-Right',
        'bottom-left': '◲ Bottom-Left',
        'bottom-right': '◳ Bottom-Right'
    };
    return map[pos] || pos;
}

function uid() { return 'id-' + Math.random().toString(36).slice(2, 10); }

// ============================================================
// EVENTS
// ============================================================
function bindEvents() {
    // Workspace name edits
    document.getElementById('workspaceName').addEventListener('change', () => {
        const ws = getActiveWorkspace();
        if (ws) {
            ws.name = document.getElementById('workspaceName').value.trim();
            renderSidebar();
            saveConfig();
        }
    });

    // Add new workspace buttons
    document.getElementById('addWorkspaceBtn').addEventListener('click', openWsModal);
    document.getElementById('emptyAddBtn').addEventListener('click', openWsModal);

    // Delete workspace
    document.getElementById('deleteWorkspaceBtn').addEventListener('click', deleteWorkspace);

    // Launch
    document.getElementById('launchBtn').addEventListener('click', launchWorkspace);

    // Add App button
    document.getElementById('addAppBtn').addEventListener('click', () => openAppModal(null));

    // App Modal events
    document.getElementById('modalClose').addEventListener('click', closeAppModal);
    document.getElementById('modalCancelBtn').addEventListener('click', closeAppModal);
    document.getElementById('modalSaveBtn').addEventListener('click', saveApp);
    document.getElementById('modalOverlay').addEventListener('click', (e) => {
        if (e.target === document.getElementById('modalOverlay')) closeAppModal();
    });

    // Position preview update
    document.getElementById('appPosition').addEventListener('change', updatePositionPreview);

    // Workspace name modal
    document.getElementById('wsModalClose').addEventListener('click', closeWsModal);
    document.getElementById('wsModalCancelBtn').addEventListener('click', closeWsModal);
    document.getElementById('wsModalCreateBtn').addEventListener('click', () => {
        const name = document.getElementById('wsModalName').value.trim();
        if (!name) { showToast('Please enter a workspace name', 'error'); return; }
        createWorkspace(name);
        closeWsModal();
        showToast('Workspace created!', 'success');
    });
    document.getElementById('wsModalOverlay').addEventListener('click', (e) => {
        if (e.target === document.getElementById('wsModalOverlay')) closeWsModal();
    });
    document.getElementById('wsModalName').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('wsModalCreateBtn').click();
    });

    // Keyboard shortcut — Escape closes modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { closeAppModal(); closeWsModal(); }
    });

    // Auto-select first workspace if exists
    if (config.workspaces.length > 0) {
        selectWorkspace(config.workspaces[0].id);
    }
}
