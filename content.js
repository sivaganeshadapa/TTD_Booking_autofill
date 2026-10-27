// TTD Darshan Auto-Fill Pro - Content Script v2.2
// Robust autofill for ttdevasthanams.ap.gov.in (SED, Sevas, Srivani, Accommodation)
// Handles React 16+ synthetic events, _valueTracker, Angular formControl, and floating dropdowns.

(function () {
  'use strict';

  console.log('[TTD Pro] Content script initialized on:', window.location.href);

  // --- UTILITIES ---

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const settle = async () => {
    await nextFrame();
    await sleep(40);
  };

  const norm = (str) => (str || '').toString().toLowerCase().trim().replace(/\s+/g, ' ');

  // Filter for real, interactive inputs on page (ignoring hidden template inputs)
  function isInteractive(el) {
    if (!el || el.disabled) return false;
    if (el.type === 'hidden') return false;
    if (el.closest('.ng-hide, [hidden], template')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function getInputs(selector, scope = document) {
    const list = Array.from(scope.querySelectorAll(selector));
    return list.filter(isInteractive);
  }

  // --- STATE MATCHER ---

  const STATE_GROUPS = [
    ["andhra pradesh", "ap"],
    ["telangana", "ts", "tg"],
    ["tamil nadu", "tamilnadu", "tn"],
    ["karnataka", "ka"],
    ["kerala", "kl"],
    ["maharashtra", "mh"],
    ["odisha", "orissa", "od", "or"],
    ["puducherry", "pondicherry", "py"],
    ["uttarakhand", "uttaranchal", "uk"],
    ["uttar pradesh", "up"],
    ["madhya pradesh", "mp"],
    ["west bengal", "wb"],
    ["himachal pradesh", "hp"],
    ["arunachal pradesh", "ar"],
    ["jammu and kashmir", "j and k", "jk"],
    ["andaman and nicobar", "andaman and nicobar islands", "an"],
    ["delhi", "new delhi", "nct of delhi", "dl"],
    ["chhattisgarh", "chattisgarh", "cg"],
    ["gujarat", "gj"],
    ["rajasthan", "rj"],
    ["punjab", "pb"],
    ["haryana", "hr"],
    ["bihar", "br"],
    ["jharkhand", "jh"],
    ["goa", "ga"],
    ["assam", "as"],
    ["chandigarh", "ch"]
  ];

  const stateKey = (s) => norm(s).replace(/&/g, " and ").replace(/[^a-z]/g, "");
  const STATE_GROUP_OF = new Map();
  STATE_GROUPS.forEach((group, i) => group.forEach((name) => STATE_GROUP_OF.set(stateKey(name), i)));

  function matchState(saved, text) {
    if (!saved || !text) return false;
    const key1 = stateKey(saved);
    const key2 = stateKey(text);
    if (key1 === key2) return true;
    const g1 = STATE_GROUP_OF.get(key1);
    const g2 = STATE_GROUP_OF.get(key2);
    return g1 !== undefined && g1 === g2;
  }

  // --- CONTROLLED INPUT SETTER (REACT & ANGULAR COMPATIBLE) ---

  function setNativeValue(el, value) {
    if (!el || value === undefined || value === null) return false;
    const target = String(value).trim();
    const previous = el.value || '';

    el.focus();

    // 1. React private _valueTracker bypass
    try {
      const tracker = el._valueTracker;
      if (tracker && typeof tracker.setValue === 'function') {
        tracker.setValue(previous !== target ? previous : '');
      }
    } catch (e) {}

    // 2. Native Prototype Setter
    const prototype = Object.getPrototypeOf(el);
    const desc = Object.getOwnPropertyDescriptor(prototype, 'value') ||
                 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') ||
                 Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (desc && desc.set) {
      desc.set.call(el, target);
    } else {
      el.value = target;
    }

    // 3. React Fiber Synthetic onChange
    const reactKey = Object.keys(el).find(k => k.startsWith('__reactProps$') || k.startsWith('__reactFiber$'));
    if (reactKey && el[reactKey]?.onChange) {
      try {
        el[reactKey].onChange({
          target: el,
          currentTarget: el,
          preventDefault: () => {},
          stopPropagation: () => {},
          bubbles: true,
          nativeEvent: new Event('input')
        });
      } catch (e) {}
    }

    // 4. Standard DOM and Angular Events
    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: target }));
    } catch (e) {}
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: target.slice(-1) }));
    el.dispatchEvent(new FocusEvent('blur', { bubbles: true, cancelable: true }));

    return (el.value || '').trim() === target;
  }

  // Ensure fields don't get wiped by React during async state reconciliation
  async function recheckAndRestore(written) {
    await settle();
    for (const [el, val] of written) {
      if (el && el.isConnected && (el.value || '').trim() !== val) {
        console.log('[TTD Pro] Restoring wiped value for field:', el.name || el.id, '->', val);
        setNativeValue(el, val);
        await settle();
      }
    }
    // Tab out/blur to clear validator error messages
    for (const [el] of written) {
      if (el && el.isConnected) {
        el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
      }
    }
  }

  // --- DROPDOWN SELECTION (SELECT & CUSTOM FLOATING COMBOBOXES) ---

  async function selectDropdown(el, targetValue, isStateField = false) {
    if (!el || !targetValue) return false;
    const target = norm(targetValue);

    // Case A: Standard HTML <select>
    if (el.tagName === 'SELECT') {
      const options = Array.from(el.options);
      let match = options.find(o => norm(o.text) === target || norm(o.value) === target);
      if (!match && isStateField) {
        match = options.find(o => matchState(targetValue, o.text) || matchState(targetValue, o.value));
      }
      if (!match) {
        match = options.find(o => norm(o.text).includes(target) || target.includes(norm(o.text)));
      }
      if (match) {
        setNativeValue(el, match.value);
        return true;
      }
      return false;
    }

    // Case B: React / Angular Combobox or Read-only input with floating list
    el.focus();
    el.click();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));

    const optionSelectors = [
      '[class*="floatingDropdown_listItem"]',
      '[class*="dropdown_scroll"] li',
      '.dropdown_scroll li',
      '[role="option"]',
      'mat-option',
      '.dropdown-menu li',
      '.select-option',
      'ul[style*="list-style-type: none"] li',
      'div[class*="option"]',
      'li'
    ];

    for (let attempt = 0; attempt < 12; attempt++) {
      await sleep(60);
      let foundOption = null;

      for (const sel of optionSelectors) {
        const items = Array.from(document.querySelectorAll(sel)).filter(isInteractive);
        for (const item of items) {
          const text = norm(item.textContent);
          if (!text) continue;

          if (text === target) {
            foundOption = item;
            break;
          }
          if (isStateField && matchState(targetValue, item.textContent)) {
            foundOption = item;
            break;
          }
          if (text.includes(target) || (target.length > 3 && target.includes(text))) {
            foundOption = item;
            break;
          }
        }
        if (foundOption) break;
      }

      if (foundOption) {
        foundOption.click();
        foundOption.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        await sleep(40);
        document.body.click(); // close dropdown overlay
        console.log('[TTD Pro] Selected option:', targetValue);
        return true;
      }
    }

    // Fallback: direct write if dropdown failed to open
    setNativeValue(el, targetValue);
    document.body.click();
    return true;
  }

  // --- GENERAL / CONTACT & ADDRESS FILLING ---

  async function fillContactDetails(contact) {
    if (!contact) return false;
    console.log('[TTD Pro] Filling Contact & Address details...', contact);
    sendStatus('running', 'Filling Contact & Address details...');

    const written = [];

    const findFirst = (...selectors) => {
      for (const sel of selectors) {
        const matches = getInputs(sel);
        if (matches.length > 0) return matches[0];
      }
      return null;
    };

    const findLast = (...selectors) => {
      for (const sel of selectors) {
        const matches = getInputs(sel);
        if (matches.length > 0) return matches[matches.length - 1];
      }
      return null;
    };

    // 1. Country (India)
    if (contact.country) {
      const countryEl = findLast('input[name="country"]', 'input[name="pilgrimCountry"]', 'select[name="country"]');
      if (countryEl) {
        await selectDropdown(countryEl, contact.country);
        await settle();
      }
    }

    // 2. State
    if (contact.state) {
      const stateEl = findLast(
        'input[name="state"]',
        'select[name="state"]',
        'input[name="pilgrimState"]',
        'mat-select[formcontrolname="state"]',
        '[formcontrolname="state"]'
      );
      if (stateEl) {
        await selectDropdown(stateEl, contact.state, true);
        await settle();
      }
    }

    // 3. City / District
    if (contact.city) {
      const cityEl = findLast(
        'input[name="city"]',
        'input[name="pilgrimCity"]',
        'input[name="district"]',
        'input[formcontrolname="city"]',
        'input[placeholder*="city" i]'
      );
      if (cityEl) {
        setNativeValue(cityEl, contact.city);
        written.push([cityEl, contact.city]);
        await settle();
      }
    }

    // 4. Email Address
    if (contact.email) {
      const emailEl = findLast(
        'input[name="email"]',
        'input[name="emailId"]',
        'input[name="pilgrimEmail"]',
        'input[type="email"]',
        'input[formcontrolname="email"]',
        'input[formcontrolname="emailId"]',
        'input[placeholder*="email" i]'
      );
      if (emailEl) {
        setNativeValue(emailEl, contact.email);
        written.push([emailEl, contact.email]);
        await settle();
      }
    }

    // 5. Mobile Number
    if (contact.mobile) {
      const mobileEl = findLast(
        'input[name="mobile"]',
        'input[name="mobileNo"]',
        'input[name="phone"]',
        'input[name="contactNumber"]',
        'input[formcontrolname="mobile"]',
        'input[formcontrolname="mobileNo"]',
        'input[placeholder*="mobile" i]',
        'input[placeholder*="phone" i]'
      );
      if (mobileEl) {
        setNativeValue(mobileEl, contact.mobile);
        written.push([mobileEl, contact.mobile]);
        await settle();
      }
    }

    // 6. Pincode
    if (contact.pincode) {
      const pinEl = findFirst(
        'input[name="pincode"]',
        'input[name="pilgrimPincode"]',
        'input[name="zipCode"]',
        'input[formcontrolname="pincode"]',
        'input[placeholder*="pin" i]',
        'input[placeholder*="zip" i]'
      );
      if (pinEl) {
        setNativeValue(pinEl, contact.pincode);
        written.push([pinEl, contact.pincode]);
        await settle();
      }
    }

    // 7. Address Line / Street
    if (contact.address) {
      const addrEl = findFirst(
        'input[name="address"]',
        'input[name="address1"]',
        'input[name="addressLine1"]',
        'input[name="residentialAdrs"]',
        'input[formcontrolname="address"]',
        'input[placeholder*="address" i]'
      );
      if (addrEl) {
        setNativeValue(addrEl, contact.address);
        written.push([addrEl, contact.address]);
        await settle();
      }
    }

    if (written.length > 0) {
      await recheckAndRestore(written);
      return true;
    }
    return false;
  }

  // --- PILGRIM DETAILS FILLING ---

  async function fillAllPilgrims(pilgrims) {
    if (!pilgrims || pilgrims.length === 0) return 0;

    // Detect Name inputs on the page
    let nameInputs = getInputs('input[name="name"], input[name="fname"], input[formcontrolname="name"], input[placeholder*="Name" i]');

    // Check Srivani style (fName0, fName1, etc.)
    if (nameInputs.length === 0) {
      nameInputs = getInputs('input[name^="fName"]');
    }

    if (nameInputs.length === 0) {
      console.warn('[TTD Pro] No pilgrim name fields detected on current page.');
      return 0;
    }

    const totalToFill = Math.min(nameInputs.length, pilgrims.length);
    console.log(`[TTD Pro] Found ${nameInputs.length} pilgrim slots on page. Filling ${totalToFill} pilgrim(s)...`);

    let filledCount = 0;

    for (let i = 0; i < totalToFill; i++) {
      const pilgrim = pilgrims[i];
      if (!pilgrim || !pilgrim.name) continue;

      sendStatus('running', `Filling Pilgrim ${i + 1} of ${totalToFill} (${pilgrim.name})...`);
      await fillSinglePilgrim(i, pilgrim);
      filledCount++;
      await settle();
    }

    return filledCount;
  }

  async function fillSinglePilgrim(index, pilgrim) {
    const written = [];

    // Helper to get element by name pattern or index
    const getNth = (selector) => {
      const list = getInputs(selector);
      return list[index] || null;
    };

    // 1. Name Field
    const nameEl = getNth('input[name="name"], input[name="fname"], input[name^="fName"], input[formcontrolname="name"], input[placeholder*="Name" i]');
    if (nameEl && pilgrim.name) {
      setNativeValue(nameEl, pilgrim.name);
      written.push([nameEl, pilgrim.name]);
      await settle();
    }

    // 2. Age Field
    const ageEl = getNth('input[name="age"], input[name^="age"], input[formcontrolname="age"], input[placeholder*="Age" i]');
    if (ageEl && pilgrim.age) {
      setNativeValue(ageEl, String(pilgrim.age));
      written.push([ageEl, String(pilgrim.age)]);
      await settle();
    }

    // Recheck name & age before dropdowns
    if (written.length > 0) {
      await recheckAndRestore(written);
    }

    // 3. Gender Field
    if (pilgrim.gender) {
      const genderEl = getNth('input[name="gender"], select[name="gender"], select[name^="gender"], mat-select[formcontrolname="gender"], [formcontrolname="gender"]');
      if (genderEl) {
        await selectDropdown(genderEl, pilgrim.gender);
        await sleep(50);
      }
    }

    // 4. Photo ID Proof Type
    const idProofValue = pilgrim.idType || pilgrim.idProof || 'Aadhaar Card';
    const idTypeEl = getNth('input[name="photoIdType"], input[name="idType"], input[name="idProofType"], select[name*="proof"], mat-select[formcontrolname="photoIdType"]');
    if (idTypeEl) {
      await selectDropdown(idTypeEl, idProofValue);
      await sleep(150); // wait for ID number field to become enabled if conditional
    }

    // 5. Photo ID Number
    if (pilgrim.idNumber) {
      const idNumEl = getNth('input[name="idProofNumber"], input[name="idNumber"], input[name="photoIdNumber"], input[name^="proofId"], input[placeholder*="ID" i]');
      if (idNumEl) {
        if (idNumEl.disabled) idNumEl.removeAttribute('disabled');
        setNativeValue(idNumEl, String(pilgrim.idNumber));
        await settle();
      }
    }

    console.log(`[TTD Pro] Pilgrim ${index + 1} filled.`);
  }

  // --- BUTTON NAVIGATION HELPERS ---

  function findButtonByText(keywords) {
    const all = Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"], a.btn'));
    for (const btn of all) {
      if (!isInteractive(btn)) continue;
      const text = norm(btn.textContent || btn.value || '');
      if (keywords.some(k => text.includes(norm(k)))) {
        return btn;
      }
    }
    return null;
  }

  async function handleContinue() {
    console.log('[TTD Pro] Looking for Continue / Proceed button...');
    // Check Break Darshan #pasok button first
    const pasokBtn = document.querySelector('#pasok');
    if (pasokBtn && isInteractive(pasokBtn)) {
      pasokBtn.click();
      console.log('[TTD Pro] Clicked #pasok button');
      return true;
    }

    const btn = findButtonByText(['continue', 'proceed', 'next', 'submit']);
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await sleep(250);
      btn.click();
      console.log('[TTD Pro] Clicked Continue button');
      return true;
    }
    return false;
  }

  async function handlePayNow(maxWaitSeconds = 15) {
    console.log('[TTD Pro] Waiting for Review / Pay Now button...');
    const start = Date.now();
    while (Date.now() - start < maxWaitSeconds * 1000) {
      await sleep(600);
      const payBtn = findButtonByText(['pay now', 'paynow', 'pay', 'proceed to pay', 'make payment']);
      if (payBtn) {
        sendStatus('running', 'Found Pay Now! Clicking...');
        await sleep(300);
        payBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(200);
        payBtn.click();
        console.log('[TTD Pro] Clicked Pay Now button');
        return true;
      }
    }
    return false;
  }

  // --- STATUS MESSAGING ---

  function sendStatus(type, message) {
    try {
      chrome.runtime.sendMessage({ action: 'statusUpdate', type, message });
    } catch (e) {}
  }

  // --- MAIN ORCHESTRATION ---

  async function runAutomation(pilgrims, contact, options = {}) {
    const { autoClickContinue = true, autoClickPayNow = true } = options;

    console.log('[TTD Pro] Executing auto-fill run...', { pilgrimsCount: (pilgrims || []).length, contact });
    sendStatus('running', 'Starting auto-fill...');

    // 1. Fill Contact & Address Details
    const contactFilled = await fillContactDetails(contact);
    await settle();

    // 2. Fill Pilgrims Details
    const pilgrimsFilled = await fillAllPilgrims(pilgrims);
    await settle();

    if (!contactFilled && pilgrimsFilled === 0) {
      // Check if we are already on a Review or Payment page
      const payBtn = findButtonByText(['pay now', 'paynow', 'pay', 'proceed to pay']);
      if (payBtn && autoClickPayNow) {
        sendStatus('running', 'On Review page — clicking Pay Now...');
        payBtn.click();
        return { success: true, message: 'Clicked Pay Now on review page.' };
      }

      return {
        success: false,
        error: 'No form fields found on this page. Please ensure you are on the TTD booking/pilgrim details screen.'
      };
    }

    sendStatus('running', `Filled details (${pilgrimsFilled} pilgrim(s)). Preparing next step...`);
    await sleep(400);

    // 3. Handle Continue Button
    if (!autoClickContinue) {
      sendStatus('success', 'Details filled! Please review and click Continue manually.');
      return { success: true, pilgrimsFilled, contactFilled };
    }

    const clickedContinue = await handleContinue();
    if (!clickedContinue) {
      sendStatus('success', 'Details filled! Ready to proceed.');
      return { success: true, pilgrimsFilled, contactFilled };
    }

    sendStatus('running', 'Clicked Continue! Waiting for Review page...');

    // 4. Handle Pay Now Button
    if (!autoClickPayNow) {
      sendStatus('success', 'Moved to next step! Auto-pay is disabled.');
      return { success: true, pilgrimsFilled, contactFilled };
    }

    const clickedPay = await handlePayNow(12);
    if (clickedPay) {
      sendStatus('success', '✓ Clicked Pay Now! Complete your payment on the page.');
      return { success: true, pilgrimsFilled, contactFilled };
    } else {
      sendStatus('warning', 'Details filled and Continue clicked! Please click Pay Now manually if ready.');
      return { success: true, pilgrimsFilled, contactFilled, warning: 'Pay Now button not found in time.' };
    }
  }

  // --- MESSAGE LISTENER ---

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'ping') {
      sendResponse({ alive: true, url: window.location.href });
      return true;
    }

    if (request.action === 'autoFill') {
      const { pilgrims, contact, options } = request;
      runAutomation(pilgrims, contact, options || {})
        .then(result => sendResponse(result))
        .catch(err => {
          console.error('[TTD Pro] Execution error:', err);
          sendResponse({ success: false, error: err.message });
        });
      return true; // Keep message channel open for async response
    }
  });

})();
