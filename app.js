const STORAGE_KEY = 'dragon-bandwidth-buddy-v2';

const STAGES = [
  { name: 'Dragon Egg', icon: '🥚', thresholdMb: 0 },
  { name: 'Wyrmling', icon: '🐉', thresholdMb: 5000 },
  { name: 'Drake', icon: '🐲', thresholdMb: 25000 },
  { name: 'Ancient Dragon', icon: '🐲🔥', thresholdMb: 100000 },
];

const nodes = {
  pollInterval: document.querySelector('#pollInterval'),
  saveConfig: document.querySelector('#saveConfig'),
  pollNow: document.querySelector('#pollNow'),
  status: document.querySelector('#status'),
  petSprite: document.querySelector('#petSprite'),
  stageLabel: document.querySelector('#stageLabel'),
  usageLabel: document.querySelector('#usageLabel'),
  speedLabel: document.querySelector('#speedLabel'),
  moodLabel: document.querySelector('#moodLabel'),
  growthMeter: document.querySelector('#growthMeter'),
};

let state = {
  config: { pollInterval: 30 },
  usageHistoricalMb: 0,
  speedMbps: 0,
  lastUpdated: null,
};

let pollTimer = null;

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    state = {
      ...state,
      ...parsed,
      config: { ...state.config, ...(parsed.config || {}) },
    };
  } catch {
    setStatus('Saved data looked corrupted; reset to defaults.');
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function setStatus(message) {
  nodes.status.textContent = message;
}

function stageForUsage(usageMb) {
  return STAGES.reduce((acc, stage) => (usageMb >= stage.thresholdMb ? stage : acc), STAGES[0]);
}

function growthPercent(usageMb) {
  const current = stageForUsage(usageMb);
  const idx = STAGES.findIndex((s) => s.name === current.name);
  const next = STAGES[idx + 1];
  if (!next) return 100;
  const progress = usageMb - current.thresholdMb;
  const required = next.thresholdMb - current.thresholdMb;
  return Math.max(0, Math.min(100, Math.round((progress / required) * 100)));
}

function moodForSpeed(speedMbps) {
  if (speedMbps < 0.1) return 'Dormant';
  if (speedMbps < 2) return 'Swooping';
  if (speedMbps < 10) return 'Hunting';
  return 'Inferno';
}

function formatMb(value) {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: value > 1000 ? 0 : 1 })} MB`;
}

function render() {
  const stage = stageForUsage(state.usageHistoricalMb);
  const mood = moodForSpeed(state.speedMbps);
  nodes.petSprite.textContent = stage.icon;
  nodes.stageLabel.textContent = stage.name;
  nodes.usageLabel.textContent = formatMb(state.usageHistoricalMb);
  nodes.speedLabel.textContent = `${state.speedMbps.toFixed(2)} MB/s`;
  nodes.moodLabel.textContent = mood;
  nodes.growthMeter.value = growthPercent(state.usageHistoricalMb);
  nodes.petSprite.classList.toggle('happy', mood === 'Hunting');
  nodes.petSprite.classList.toggle('alert', mood === 'Inferno');
}

async function fetchStats() {
  const response = await fetch('/api/pet-stats');
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${response.status}`);
  }
  return response.json();
}

async function pollStats() {
  try {
    setStatus('Polling SABnzbd proxy...');
    const data = await fetchStats();
    state.usageHistoricalMb = Math.max(0, data.usageHistoricalMb || 0);
    state.speedMbps = Math.max(0, data.speedMbps || 0);
    state.lastUpdated = data.generatedAt || new Date().toISOString();
    render();
    saveState();
    setStatus(`Updated at ${new Date(state.lastUpdated).toLocaleTimeString()}`);
  } catch (error) {
    setStatus(`Proxy poll failed: ${error.message}`);
  }
}

function schedulePolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(pollStats, state.config.pollInterval * 1000);
}

function bindUi() {
  nodes.saveConfig.addEventListener('click', () => {
    const interval = Number.parseInt(nodes.pollInterval.value, 10);
    state.config.pollInterval = Number.isFinite(interval) ? Math.max(5, interval) : 30;
    nodes.pollInterval.value = String(state.config.pollInterval);
    saveState();
    schedulePolling();
    setStatus('Settings saved.');
  });
  nodes.pollNow.addEventListener('click', pollStats);
}

function hydrateUi() {
  nodes.pollInterval.value = String(state.config.pollInterval);
}

function init() {
  loadState();
  hydrateUi();
  bindUi();
  render();
  schedulePolling();
}

init();
