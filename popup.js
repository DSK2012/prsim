// TabSage Popup Script

const STORAGE_KEY = 'tabsage_config';

let currentProvider = 'gemini';
let savedConfig = null;
let groupingMode = 'detailed'; // 'detailed' | 'highlevel'

const MODE_DESCS = {
  detailed: 'Groups by specific topic — "Machine Learning", "React", "Research Papers"',
  highlevel: 'Broad buckets — "Learning & Study", "Shopping", "Google Searches", "Misc"'
};

// ── Init ──
document.addEventListener('DOMContentLoaded', async () => {
  await loadConfig();
  await updateTabCount();
  initEventListeners();
});

async function loadConfig() {
  return new Promise(resolve => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      savedConfig = result[STORAGE_KEY] || null;
      if (savedConfig) {
        populateSettings(savedConfig);
        updateProviderBadge(savedConfig.provider);
        document.getElementById('organizeBtn').disabled = false;
      }
      resolve();
    });
  });
}

async function updateTabCount() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const validCount = tabs.filter(t => 
    t.url && 
    !t.url.startsWith('chrome://') && 
    !t.url.startsWith('chrome-extension://') &&
    !t.url.startsWith('about:')
  ).length;
  document.getElementById('tabCount').textContent = validCount;
}

function updateProviderBadge(provider) {
  const dot = document.getElementById('providerDot');
  const label = document.getElementById('providerLabel');
  dot.className = 'dot active-' + provider;
  const names = { gemini: 'Gemini AI', groq: 'Groq AI', huggingface: 'HuggingFace' };
  label.textContent = names[provider] || provider;
}

function populateSettings(config) {
  if (!config) return;
  currentProvider = config.provider || 'gemini';

  // Update chip active state
  document.querySelectorAll('.provider-chip').forEach(c => {
    c.classList.toggle('active', c.dataset.provider === currentProvider);
  });
  showProviderConfig(currentProvider);

  if (config.provider === 'gemini') {
    if (config.apiKey) document.getElementById('gemini-key').value = config.apiKey;
    if (config.model) document.getElementById('gemini-model').value = config.model;
  } else if (config.provider === 'groq') {
    if (config.apiKey) document.getElementById('groq-key').value = config.apiKey;
    if (config.model) document.getElementById('groq-model').value = config.model;
  } else if (config.provider === 'huggingface') {
    if (config.apiKey) document.getElementById('hf-key').value = config.apiKey;
    if (config.model) document.getElementById('hf-model').value = config.model;
  }
}

function showProviderConfig(provider) {
  document.querySelectorAll('.provider-config').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById('config-' + provider);
  if (target) target.classList.remove('hidden');
}

function initEventListeners() {
  // Settings toggle
  document.getElementById('settingsToggle').addEventListener('click', () => {
    const main = document.getElementById('mainView');
    const settings = document.getElementById('settingsView');
    main.classList.toggle('hidden');
    settings.classList.toggle('hidden');
  });

  // Provider chips
  document.querySelectorAll('.provider-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      currentProvider = chip.dataset.provider;
      document.querySelectorAll('.provider-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      showProviderConfig(currentProvider);
    });
  });

  // Eye buttons (show/hide password)
  document.querySelectorAll('.eye-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  });

  // Save settings
  document.getElementById('saveSettings').addEventListener('click', saveSettings);

  // Organize button
  document.getElementById('organizeBtn').addEventListener('click', handleOrganizeClick);

  // Confirm bar buttons
  document.getElementById('confirmYes').addEventListener('click', () => {
    hideConfirmBar();
    runOrganize();
  });
  document.getElementById('confirmNo').addEventListener('click', () => {
    hideConfirmBar();
  });

  // Ungroup button
  document.getElementById('ungroupBtn').addEventListener('click', ungroupAll);

  // Grouping mode toggle
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      groupingMode = btn.dataset.mode;
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('modeDesc').textContent = MODE_DESCS[groupingMode];
    });
  });
}

async function saveSettings() {
  let apiKey, model;

  const DEFAULTS = {
    gemini: 'gemini-2.0-flash',
    groq: 'llama-3.3-70b-versatile',
    huggingface: 'mistralai/Mixtral-8x7B-Instruct-v0.1'
  };

  if (currentProvider === 'gemini') {
    apiKey = document.getElementById('gemini-key').value.trim();
    model = document.getElementById('gemini-model').value.trim() || DEFAULTS.gemini;
  } else if (currentProvider === 'groq') {
    apiKey = document.getElementById('groq-key').value.trim();
    model = document.getElementById('groq-model').value.trim() || DEFAULTS.groq;
  } else if (currentProvider === 'huggingface') {
    apiKey = document.getElementById('hf-key').value.trim();
    model = document.getElementById('hf-model').value.trim() || DEFAULTS.huggingface;
  }

  if (!apiKey) {
    showSaveStatus('⚠ Please enter an API key', 'error');
    return;
  }

  const config = { provider: currentProvider, apiKey, model };
  
  await new Promise(resolve => {
    chrome.storage.local.set({ [STORAGE_KEY]: config }, resolve);
  });

  savedConfig = config;
  updateProviderBadge(currentProvider);
  document.getElementById('organizeBtn').disabled = false;
  showSaveStatus('✓ Saved!', 'success');

  setTimeout(() => {
    document.getElementById('settingsView').classList.add('hidden');
    document.getElementById('mainView').classList.remove('hidden');
  }, 800);
}

function showSaveStatus(msg, type) {
  const el = document.getElementById('saveStatus');
  el.textContent = msg;
  el.style.color = type === 'error' ? 'var(--danger)' : 'var(--success)';
  setTimeout(() => { el.textContent = ''; }, 3000);
}

function hideConfirmBar() {
  document.getElementById('confirmBar').classList.add('hidden');
}

async function handleOrganizeClick() {
  if (!savedConfig) return;

  const existingGroups = await chrome.tabGroups.query({ windowId: chrome.windows.WINDOW_ID_CURRENT });
  if (existingGroups.length > 0) {
    const bar = document.getElementById('confirmBar');
    document.getElementById('confirmMsg').textContent =
      `${existingGroups.length} existing group${existingGroups.length !== 1 ? 's' : ''} will be removed and replaced.`;
    bar.classList.remove('hidden');
    return;
  }

  runOrganize();
}

async function runOrganize() {
  if (!savedConfig) return;

  const btn = document.getElementById('organizeBtn');
  const groupsResult = document.getElementById('groupsResult');

  btn.classList.add('loading');
  btn.querySelector('.btn-text').textContent = 'Analyzing tabs';
  groupsResult.style.display = 'none';

  setStatus('Sending tab titles to AI', 'loading');

  try {
    const response = await chrome.runtime.sendMessage({
      action: 'classifyAndGroup',
      options: {
        provider: savedConfig.provider,
        apiKey: savedConfig.apiKey,
        model: savedConfig.model,
        mode: groupingMode
      }
    });

    if (response.error) {
      setStatus('✗ ' + response.error, 'error');
    } else {
      setStatus(`✓ ${response.totalTabs} tabs organized`, 'success');
      showGroupsResult(response.groups);
      await updateTabCount();
    }
  } catch (e) {
    setStatus('✗ ' + e.message, 'error');
  } finally {
    btn.classList.remove('loading');
    btn.querySelector('.btn-text').textContent = 'Organize with AI';
  }
}

function setStatus(msg, type) {
  const el = document.getElementById('statusArea');
  el.textContent = msg;
  el.className = 'status-area ' + type;
  if (type === 'loading') {
    el.classList.add('loading-dots');
  }
}

function showGroupsResult(groups) {
  const container = document.getElementById('groupsResult');
  const list = document.getElementById('groupsList');
  
  const COLORS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];
  
  list.innerHTML = groups.map((g, i) => `
    <div class="group-item">
      <div class="group-swatch swatch-${COLORS[i % COLORS.length]}"></div>
      <span class="group-name">${escapeHtml(g.name)}</span>
      <span class="group-count">${g.count} tab${g.count !== 1 ? 's' : ''}</span>
    </div>
  `).join('');

  container.style.display = 'block';
}

async function ungroupAll() {
  const btn = document.getElementById('ungroupBtn');
  btn.textContent = 'Clearing...';
  
  try {
    await chrome.runtime.sendMessage({ action: 'ungroupAll' });
    document.getElementById('groupsResult').style.display = 'none';
    setStatus('All groups cleared', 'success');
  } catch (e) {
    setStatus('✗ ' + e.message, 'error');
  } finally {
    btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg> Clear all groups`;
  }
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
