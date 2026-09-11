// TTD Darshan Auto-Fill Pro - Content Script v2.1
// Handles: pilgrim fill -> Continue -> Pay Now + Address Fields
// Works with Angular/dynamic rendering, slow loads, partial renders

(function () {
  'use strict';

  console.log('[TTD Pro] Content script loaded on:', window.location.href);

  // --- UTILITIES ---

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  // Find all matching inputs that are actually visible
  function getVisibleInputs(selectors) {
    const all = document.querySelectorAll(selectors);
    return Array.from(all).filter(el => {
      const rect = el.getBoundingClientRect();
      // Must be visible, have size, and not be explicitly disabled
      return rect.width > 0 && rect.height > 0 && !el.disabled;
    });
  }

  // Wait for multiple elements
  async function waitForElements(selector, minCount = 1, timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const els = getVisibleInputs(selector);
      if (els.length >= minCount) return els;
      await sleep(200);
    }
    throw new Error(Timeout: expected + of "");
  }

  // Trigger Angular/React-compatible input event
  function triggerInputEvents(el, value) {
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, 'value'
    );
    if (nativeInputValueSetter && nativeInputValueSetter.set) {
      nativeInputValueSetter.set.call(el, value);
    } else {
      el.value = value;
    }
    ['input', 'change', 'blur', 'keyup'].forEach(evtName => {
      el.dispatchEvent(new Event(evtName, { bubbles: true, cancelable: true }));
    });
    // Angular-specific
    el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: value }));
  }

  // --- FILL A SINGLE PILGRIM ---

  async function fillPilgrimByIndex(index, pilgrim) {
    console.log([TTD Pro] Filling pilgrim :, pilgrim.name);

    await fillNameField(index, pilgrim.name);
    await sleep(30);

    await fillAgeField(index, String(pilgrim.age));
    await sleep(30);

    if (pilgrim.gender) {
      await selectDropdown(index, 'gender', pilgrim.gender);
      await sleep(60);
    }

    if (pilgrim.idType) {
      await selectDropdown(index, 'photoIdType', pilgrim.idType);
      await sleep(100); 
    }

    if (pilgrim.idNumber) {
      await fillIdNumber(index, String(pilgrim.idNumber));
      await sleep(30);
    }

    console.log([TTD Pro] Pilgrim  filled);
  }

  async function fillNameField(index, value) {
    const inputs = getVisibleInputs('input[name="fname"], input[name="name"], input[formcontrolname="name"], input[placeholder*="Name"]');
    if (!inputs[index]) throw new Error(Name field for pilgrim  not found);
    
    const input = inputs[index];
    input.focus();
    triggerInputEvents(input, value);
  }

  async function fillAgeField(index, value) {
    const inputs = getVisibleInputs('input[name="age"], input[formcontrolname="age"], input[placeholder*="Age"]');
    if (!inputs[index]) throw new Error(Age field for pilgrim  not found);

    const input = inputs[index];
    input.focus();
    triggerInputEvents(input, value);
  }

  async function fillIdNumber(index, value) {
    const inputs = getVisibleInputs('input[name="idProofNumber"], input[name="photoIdNumber"], input[name="idNumber"]');
    
    if (!inputs[index]) {
      console.warn([TTD Pro] ID number field for pilgrim  not found);
      return;
    }

    const input = inputs[index];
    if (input.disabled) {
      input.removeAttribute('disabled');
      await sleep(50);
    }

    input.focus();
    triggerInputEvents(input, value);
  }

  // --- DROPDOWN SELECTION ---

  async function selectDropdown(index, fieldName, value) {
    let triggerInputs = getVisibleInputs(input[name=""], mat-select[formcontrolname=""], mat-select[ng-reflect-name=""]);
    
    // If not found by name, try generic mat-select approaches if it's gender or idType
    if (triggerInputs.length === 0) {
      triggerInputs = getVisibleInputs('mat-select, .mat-select, [class*="dropdown"], [class*="select"]');
    }

    // Try finding the specific input based on index logic
    // Usually gender and idType alternate if there are no explicit names
    const triggerIndex = fieldName === 'gender' ? (index * 2) : (index * 2 + 1);
    let triggerInput = triggerInputs[index];
    
    if (triggerInputs.length > index * 2) {
       // If we collected generic selects, we might need to use the doubled index
       triggerInput = triggerInputs[triggerIndex] || triggerInputs[index];
    }

    if (!triggerInput) {
      console.warn([TTD Pro] Dropdown trigger for [] not found);
      return;
    }

    triggerInput.click();
    triggerInput.focus();
    await sleep(80);

    const clicked = await clickDropdownOption(value);
    if (!clicked) {
      await sleep(200);
      await clickDropdownOption(value);
    }
  }

  async function clickDropdownOption(value) {
    const optionSelectors = ['li', 'mat-option', '[role="option"]', '.dropdown-item', '.select-option'];
    for (const sel of optionSelectors) {
      const opts = getVisibleInputs(sel);
      for (const opt of opts) {
        if (opt.textContent.trim() === value || opt.textContent.trim().includes(value)) {
          opt.click();
          await sleep(30);
          console.log([TTD Pro] Selected dropdown option: "");
          return true;
        }
      }
    }
    console.warn([TTD Pro] Option "" not found in any visible dropdown);
    return false;
  }

  // --- ADDRESS FILLING ---
  
  async function fillAddress(address) {
    if (!address) return;
    
    console.log('[TTD Pro] Checking for Address fields...');
    let filledAny = false;
    
    // Helper to fill a specific generic address field
    const fillGenericField = async (selectors, value) => {
        if (!value) return;
        const inputs = getVisibleInputs(selectors);
        if (inputs.length > 0) {
            inputs[0].focus();
            triggerInputEvents(inputs[0], value);
            filledAny = true;
            await sleep(30);
        }
    };
    
    // 1. Address Line 1
    await fillGenericField('input[name="address1"], input[name="addressLine1"], input[formcontrolname="address1"], input[placeholder*="Address"]', address.line1);
    
    // 2. City
    await fillGenericField('input[name="city"], input[formcontrolname="city"], input[placeholder*="City"]', address.city);
    
    // 3. State
    if (address.state) {
        // Find state dropdown
        const stateSelects = getVisibleInputs('mat-select[formcontrolname="state"], select[name="state"], input[name="state"]');
        if (stateSelects.length > 0) {
            const st = stateSelects[0];
            st.click();
            await sleep(100);
            await clickDropdownOption(address.state);
            filledAny = true;
        }
    }
    
    // 4. Pincode / Zip Code
    await fillGenericField('input[name="zipCode"], input[name="pincode"], input[formcontrolname="zipCode"], input[placeholder*="Pin"], input[placeholder*="Zip"]', address.pincode);
    
    if (filledAny) {
       console.log('[TTD Pro] Successfully filled Address details.');
    }
  }

  // --- BUTTON HELPERS ---

  function findButtonByText(texts) {
    const allButtons = Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"], a.btn'));
    for (const btn of allButtons) {
      // Must be visible
      if (btn.offsetParent === null) continue;
      
      const t = (btn.textContent || btn.value || '').trim().toLowerCase();
      if (texts.some(text => t.includes(text.toLowerCase()))) {
        return btn;
      }
    }
    return null;
  }

  async function clickContinue() {
    console.log('[TTD Pro] Looking for Continue button...');
    const btn = findButtonByText(['continue', 'proceed', 'next']);
    if (!btn) throw new Error('Continue button not found');
    btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await sleep(300);
    btn.click();
    console.log('[TTD Pro] Clicked Continue');
  }

  // --- PAGE STATE DETECTION ---

  function isOnPilgrimFillPage() {
    const url = window.location.href;
    if (!url.includes('ttdevasthanams.ap.gov.in')) return false;
    const hasForm = getVisibleInputs('input[name="fname"], input[name="name"], input[formcontrolname="name"]').length > 0;
    return hasForm || url.includes('pilgrim') || url.includes('booking') || url.includes('seva');
  }

  function isOnReviewPage() {
    const url = window.location.href;
    if (!url.includes('ttdevasthanams.ap.gov.in')) return false;
    return url.includes('review') || url.includes('payment') || url.includes('pay') || url.includes('summary');
  }

  function isOnPaymentPage() {
    const url = window.location.href;
    return url.includes('TTDApp') || url.includes('payment') || url.includes('pay');
  }

  // --- MAIN ORCHESTRATION ---

  async function runAutomation(pilgrims, options = {}) {
    const { autoClickContinue = true, autoClickPayNow = true, address = null } = options;

    console.log('[TTD Pro] Starting automation...', { pilgrims: pilgrims.length });
    sendStatus('running', 'Starting automation...');

    // Wait for at least one name input field
    let nameFields;
    try {
      nameFields = await waitForElements('input[name="fname"], input[name="name"], input[formcontrolname="name"]', 1, 15000);
    } catch (e) {
      // Could be a review page, or address only page
      nameFields = [];
    }

    const formCount = nameFields.length;
    console.log([TTD Pro] Found  pilgrim form(s));
    
    let filled = 0;
    
    // Fill Address if configured and present
    if (address && (address.line1 || address.city || address.pincode)) {
        await fillAddress(address);
    }

    if (formCount > 0) {
        sendStatus('running', Found  pilgrim row(s). Filling...);
        const toFill = pilgrims.slice(0, formCount);
        const errors = [];

        for (let i = 0; i < toFill.length; i++) {
          try {
            await fillPilgrimByIndex(i, toFill[i]);
            filled++;
            sendStatus('running', Filled / pilgrim(s)...);
            await sleep(50);
          } catch (err) {
            console.error([TTD Pro] Error filling pilgrim :, err);
            errors.push(Pilgrim : );
          }
        }

        if (filled === 0) {
          sendStatus('error', 'Could not fill any pilgrim fields');
          return { success: false, error: 'No fields filled' };
        }

        sendStatus('running', Filled / pilgrim(s). Scrolling...);
        await sleep(400);
    }

    if (!autoClickContinue) {
      sendStatus('success', Filled details. Click Continue manually.);
      return { success: true, filled };
    }

    try {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      await sleep(600);
      await clickContinue();
      sendStatus('running', 'Clicked Continue. Waiting for review page...');
    } catch (err) {
      // Sometimes no continue button if just filling a subform
      console.log('No continue button to click, ending automation here.');
      sendStatus('success', Details filled. No continue button found.);
      return { success: true, filled };
    }

    // Wait for Review / Pay Now
    if (!autoClickPayNow) {
      sendStatus('success', Done! Next page loading...);
      return { success: true, filled };
    }

    // Poll for Pay Now button (appears after review page loads)
    let payNowAttempts = 0;
    const maxAttempts = 20;
    while (payNowAttempts < maxAttempts) {
      await sleep(800);
      const payBtn = findButtonByText(['pay now', 'pay', 'paynow']);
      if (payBtn) {
        sendStatus('running', 'Found Pay Now! Clicking...');
        await sleep(400);
        payBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(300);
        payBtn.click();
        sendStatus('success', 'Clicked Pay Now! Complete payment on the page.');
        return { success: true, filled };
      }
      payNowAttempts++;
    }

    sendStatus('warning', 'Pay Now button not found. Please click it manually.');
    return { success: true, filled, warning: 'Pay Now not auto-clicked' };
  }

  // --- STATUS MESSAGING ---

  function sendStatus(type, message) {
    try {
      chrome.runtime.sendMessage({ action: 'statusUpdate', type, message });
    } catch (e) {
      // Ignore
    }
  }

  // --- MESSAGE LISTENER ---

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'ping') {
      sendResponse({ alive: true });
      return true;
    }

    if (request.action === 'autoFill') {
      const { pilgrims, options } = request;
      runAutomation(pilgrims, options || {})
        .then(result => sendResponse(result))
        .catch(err => sendResponse({ success: false, error: err.message }));
      return true; 
    }

    if (request.action === 'getPageState') {
      sendResponse({
        url: window.location.href,
        isPilgrimPage: isOnPilgrimFillPage(),
        isReviewPage: isOnReviewPage(),
        isPaymentPage: isOnPaymentPage(),
        formCount: getVisibleInputs('input[name="fname"], input[name="name"]').length
      });
      return true;
    }
  });

})();
