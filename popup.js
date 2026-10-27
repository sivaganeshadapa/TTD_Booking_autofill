// TTD Darshan Auto-Fill Pro - Popup Script v2.2
'use strict';

const MAX_PILGRIMS = 6;

// --- INIT ---

document.addEventListener('DOMContentLoaded', async () => {
  setupTabs();
  setupContactSection();
  buildPilgrimCards();
  await loadAllData();
  attachListeners();
});

// --- TABS ---

function setupTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      const target = document.getElementById('tab-' + tab.dataset.tab);
      if (target) target.classList.add('active');
    });
  });
}

// --- CONTACT SECTION SETUP ---

function setupContactSection() {
  const toggle = document.getElementById('contactToggle');
  const section = document.getElementById('contactSection');
  if (toggle && section) {
    toggle.addEventListener('click', (e) => {
      if (e.target.id === 'btnClearContact') return;
      section.classList.toggle('collapsed');
    });
  }

  const clearBtn = document.getElementById('btnClearContact');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      ['contactEmail', 'contactMobile', 'contactCity', 'contactState', 'contactPincode', 'contactAddress'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      updateContactDot();
      saveAllData();
      showBanner('success', 'Contact details cleared');
    });
  }

  ['contactEmail', 'contactMobile', 'contactCity', 'contactState', 'contactPincode', 'contactAddress'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', updateContactDot);
      el.addEventListener('change', () => {
        updateContactDot();
        saveAllData();
      });
    }
  });
}

function updateContactDot() {
  const email = document.getElementById('contactEmail')?.value?.trim();
  const mobile = document.getElementById('contactMobile')?.value?.trim();
  const city = document.getElementById('contactCity')?.value?.trim();
  const state = document.getElementById('contactState')?.value;
  const pin = document.getElementById('contactPincode')?.value?.trim();

  const isFilled = !!(email || mobile || city || state || pin);
  const dot = document.getElementById('dot_contact');
  if (dot) dot.classList.toggle('active', isFilled);
}

// --- PILGRIM CARDS BUILDER ---

function buildPilgrimCards() {
  const list = document.getElementById('pilgrimList');
  if (!list) return;
  list.innerHTML = '';
  for (let i = 0; i < MAX_PILGRIMS; i++) {
    list.appendChild(createPilgrimCard(i));
  }
}

function createPilgrimCard(i) {
  const card = document.createElement('div');
  card.className = 'pilgrim-card' + (i > 0 ? ' collapsed' : '');
  card.id = `card_${i}`;

  card.innerHTML = `
    <div class="pilgrim-card-header" data-index="${i}">
      <div class="pilgrim-card-title">
        <span class="filled-dot" id="dot_${i}"></span>
        Pilgrim ${i + 1}
      </div>
      <div class="pilgrim-card-actions">
        <button class="btn-clear-pilgrim" data-clear="${i}" type="button">Clear</button>
        <span class="collapse-arrow">▼</span>
      </div>
    </div>
    <div class="pilgrim-card-body">
      <div class="field-group field-full">
        <label for="name_${i}">Full Name *</label>
        <input type="text" id="name_${i}" placeholder="As on Govt Photo ID" maxlength="80" autocomplete="off" />
      </div>
      <div class="field-group">
        <label for="age_${i}">Age *</label>
        <input type="number" id="age_${i}" placeholder="Age" min="1" max="120" />
      </div>
      <div class="field-group">
        <label for="gender_${i}">Gender *</label>
        <select id="gender_${i}">
          <option value="">Select</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
          <option value="Transgender">Transgender</option>
        </select>
      </div>
      <div class="field-group">
        <label for="idType_${i}">Photo ID Proof *</label>
        <select id="idType_${i}">
          <option value="">Select</option>
          <option value="Aadhaar Card">Aadhaar Card</option>
          <option value="Passport">Passport</option>
          <option value="Voter ID">Voter ID</option>
          <option value="PAN Card">PAN Card</option>
          <option value="Driving Licence">Driving Licence</option>
        </select>
      </div>
      <div class="field-group">
        <label for="idNumber_${i}">Photo ID Number *</label>
        <input type="text" id="idNumber_${i}" placeholder="ID Card Number" maxlength="25" autocomplete="off" />
      </div>
    </div>
  `;

  // Accordion toggle
  card.querySelector('.pilgrim-card-header').addEventListener('click', (e) => {
    if (e.target.classList.contains('btn-clear-pilgrim')) return;
    
    const isCurrentlyCollapsed = card.classList.contains('collapsed');
    
    // Collapse all other cards for clean UI
    document.querySelectorAll('.pilgrim-card').forEach(c => c.classList.add('collapsed'));
    
    // Expand clicked card if it was collapsed
    if (isCurrentlyCollapsed) {
      card.classList.remove('collapsed');
    }
  });

  // Live dot update
  ['name', 'age', 'gender', 'idType', 'idNumber'].forEach(field => {
    const el = card.querySelector(`#${field}_${i}`);
    if (el) {
      el.addEventListener('input', () => updateDot(i));
      el.addEventListener('change', () => {
        updateDot(i);
        saveAllData();
      });
    }
  });

  return card;
}

function updateDot(i) {
  const name = document.getElementById(`name_${i}`)?.value?.trim();
  const dot = document.getElementById(`dot_${i}`);
  if (dot) dot.classList.toggle('active', !!name);
}

// --- DATA PERSISTENCE ---

async function loadAllData() {
  const result = await chrome.storage.local.get(['pilgrims', 'contact', 'address', 'settings']);
  const pilgrims = result.pilgrims || [];
  const contact = result.contact || result.address || {};
  const settings = result.settings || { autoClickContinue: true, autoClickPayNow: true };

  // Load Contact Details
  setField('contactEmail', contact.email || '');
  setField('contactMobile', contact.mobile || contact.phone || '');
  setField('contactCity', contact.city || '');
  setField('contactState', contact.state || '');
  setField('contactPincode', contact.pincode || contact.zipCode || '');
  setField('contactAddress', contact.address || contact.line1 || '');
  updateContactDot();

  // Load Pilgrim Details
  for (let i = 0; i < MAX_PILGRIMS; i++) {
    const p = pilgrims[i];
    if (!p) continue;
    setField(`name_${i}`, p.name);
    setField(`age_${i}`, p.age);
    setField(`gender_${i}`, p.gender);
    setField(`idType_${i}`, p.idType || p.idProof);
    setField(`idNumber_${i}`, p.idNumber);
    updateDot(i);
  }

  // Load Settings
  const optContinue = document.getElementById('optContinue');
  const optPayNow = document.getElementById('optPayNow');
  if (optContinue) optContinue.checked = settings.autoClickContinue !== false;
  if (optPayNow) optPayNow.checked = settings.autoClickPayNow !== false;
}

function setField(id, value) {
  const el = document.getElementById(id);
  if (el && value !== undefined && value !== null) {
    el.value = value;
  }
}

async function saveAllData() {
  const pilgrims = [];
  for (let i = 0; i < MAX_PILGRIMS; i++) {
    const name = document.getElementById(`name_${i}`)?.value?.trim() || '';
    pilgrims.push(name ? {
      name,
      age: document.getElementById(`age_${i}`)?.value?.trim() || '',
      gender: document.getElementById(`gender_${i}`)?.value || '',
      idType: document.getElementById(`idType_${i}`)?.value || '',
      idProof: document.getElementById(`idType_${i}`)?.value || '',
      idNumber: document.getElementById(`idNumber_${i}`)?.value?.trim() || '',
    } : null);
  }

  const contact = {
    email: document.getElementById('contactEmail')?.value?.trim() || '',
    mobile: document.getElementById('contactMobile')?.value?.trim() || '',
    city: document.getElementById('contactCity')?.value?.trim() || '',
    state: document.getElementById('contactState')?.value || '',
    pincode: document.getElementById('contactPincode')?.value?.trim() || '',
    address: document.getElementById('contactAddress')?.value?.trim() || '',
    country: 'India'
  };

  const settings = {
    autoClickContinue: document.getElementById('optContinue')?.checked !== false,
    autoClickPayNow: document.getElementById('optPayNow')?.checked !== false,
  };

  await chrome.storage.local.set({ pilgrims, contact, address: contact, settings });
}

// --- ATTACH LISTENERS ---

function attachListeners() {
  // Save All button
  document.getElementById('btnSave').addEventListener('click', async () => {
    await saveAllData();
    showBanner('success', '✓ All Pilgrim & Contact details saved successfully!');
  });

  // Start Auto-Fill button (Fills both Contact and Pilgrims)
  document.getElementById('btnAutoFill').addEventListener('click', triggerAutoFill);

  // Clear All button
  document.getElementById('btnClearAll').addEventListener('click', async () => {
    if (!confirm('Clear all saved Pilgrim & Contact data?')) return;
    await chrome.storage.local.remove(['pilgrims', 'contact', 'address']);
    buildPilgrimCards();
    ['contactEmail', 'contactMobile', 'contactCity', 'contactState', 'contactPincode', 'contactAddress'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    updateContactDot();
    showBanner('success', 'All saved data cleared.');
  });

  // Clear individual pilgrim buttons
  document.getElementById('pilgrimList').addEventListener('click', async (e) => {
    const idx = e.target.dataset.clear;
    if (idx === undefined) return;
    const i = parseInt(idx, 10);
    ['name', 'age', 'gender', 'idType', 'idNumber'].forEach(f => {
      const el = document.getElementById(`${f}_${i}`);
      if (el) el.value = '';
    });
    updateDot(i);
    await saveAllData();
    showBanner('success', `Pilgrim ${i + 1} cleared`);
  });

  // Settings auto-save
  ['optContinue', 'optPayNow'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', saveAllData);
  });

  // Listen for live status messages from content.js
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === 'statusUpdate') {
      showBanner(msg.type, msg.message, msg.type === 'success' || msg.type === 'error' ? 6000 : 0);
    }
  });
}

// --- TRIGGER AUTO-FILL ---

async function triggerAutoFill() {
  // 1. Save all current values first
  await saveAllData();

  const result = await chrome.storage.local.get(['pilgrims', 'contact', 'settings']);
  const pilgrims = (result.pilgrims || []).filter(p => p && p.name);
  const contact = result.contact || {};
  const settings = result.settings || {};

  const hasPilgrims = pilgrims.length > 0;
  const hasContact = !!(contact.email || contact.mobile || contact.city || contact.state || contact.pincode);

  if (!hasPilgrims && !hasContact) {
    showBanner('error', 'Please enter and save at least one Pilgrim or Contact details first.');
    return;
  }

  // 2. Query active tab
  let tabs;
  try {
    tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (e) {
    showBanner('error', 'Cannot access browser tabs: ' + e.message);
    return;
  }

  const tab = tabs[0];
  if (!tab || !tab.url) {
    showBanner('error', 'No active tab found.');
    return;
  }

  // 3. Check if on TTD website
  const isTTD = tab.url.includes('ttdevasthanams.ap.gov.in') || tab.url.includes('tirupatibalaji.ap.gov.in');
  if (!isTTD) {
    showBanner('error', 'Please open ttdevasthanams.ap.gov.in in this tab first.');
    return;
  }

  showBanner('running', 'Connecting to TTD booking page...');

  // 4. Ensure content script is injected
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });
    await new Promise(r => setTimeout(r, 200));
  } catch (injectErr) {
    // Might already be injected via manifest; continue
  }

  // 5. Send ping to ensure alive
  try {
    await chrome.tabs.sendMessage(tab.id, { action: 'ping' });
  } catch (e) {
    showBanner('warning', 'Connecting... If page does not respond, please refresh the TTD tab.');
  }

  showBanner('running', `Auto-filling ${pilgrims.length} pilgrim(s) & contact details...`);

  // 6. Send autoFill command to content.js
  try {
    const resp = await chrome.tabs.sendMessage(tab.id, {
      action: 'autoFill',
      pilgrims,
      contact,
      options: {
        autoClickContinue: settings.autoClickContinue !== false,
        autoClickPayNow: settings.autoClickPayNow !== false
      }
    });
    handleResponse(resp);
  } catch (e) {
    showBanner('error', 'Auto-fill error: ' + e.message);
  }
}

function handleResponse(resp) {
  if (!resp) {
    showBanner('error', 'No response received. Please refresh the TTD page and try again.');
    return;
  }
  if (resp.success) {
    if (resp.warning) {
      showBanner('warning', resp.warning);
    } else {
      const parts = [];
      if (resp.pilgrimsFilled) parts.push(`${resp.pilgrimsFilled} pilgrim(s)`);
      if (resp.contactFilled) parts.push('contact/address');
      const filledText = parts.length ? parts.join(' & ') + ' filled.' : 'Details filled.';
      showBanner('success', `✓ Done! ${filledText} Ready for payment.`);
    }
  } else {
    showBanner('error', `${resp.error || 'Auto-fill could not complete. Check if form is visible.'}`);
  }
}

// --- BANNER HELPER ---

let bannerTimer = null;

function showBanner(type, message, duration = 5000) {
  const banner = document.getElementById('statusBanner');
  if (!banner) return;
  banner.textContent = message;
  banner.className = `status-banner ${type}`;
  banner.classList.remove('hidden');

  if (bannerTimer) clearTimeout(bannerTimer);
  if (duration > 0) {
    bannerTimer = setTimeout(() => {
      banner.classList.add('hidden');
    }, duration);
  }
}
