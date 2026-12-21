/* BWF Funnel v2: quote submission (with Netlify Forms file upload) and GA4 funnel events. */
(function () {
  'use strict';
  var form = document.getElementById('qform');
  var ok = document.getElementById('fok');
  if (document.documentElement.dataset.bwfFunnelBound) return;
  document.documentElement.dataset.bwfFunnelBound = 'true';

  var formId = form ? form.getAttribute('name') : 'bwf-quote';
  var kitchen = formId === 'bwf-kitchen-quote';
  var restoration = formId === 'bwf-restoration-quote';
  var page = form
    ? (kitchen ? 'kitchens' : restoration ? 'restoration' : 'home')
    : (document.currentScript && document.currentScript.getAttribute('data-bwf-page')) || 'other';
  var key = 'bwf_lead_sent';
  var windowMs = 24 * 60 * 60 * 1000;
  var sending = false;
  var confirmed = false;
  var started = false;
  var viewed = false;
  var attempts = 0;
  var invalidFields = {};
  var fields = ['name', 'phone', 'photo', 'first-name', 'last-name', 'email', 'project-type', 'city', 'message'];
  var btn = form && form.querySelector('.fsub');
  var btnText = btn && btn.querySelector('span');
  var originalButtonText = btnText && btnText.textContent;
  var serviceGroups = {
    'Custom Millwork': 'custom_millwork',
    'Custom Kitchen Cabinets': 'custom_cabinetry',
    'Cabinetry, Built-ins & Closets': 'custom_cabinetry',
    'Antique Furniture Restoration': 'antique_restoration',
    'Fine Upholstery': 'fine_upholstery',
    'Commercial / Trade': 'commercial_trade',
    'Other': 'other',
    'New Custom Kitchen': 'custom_cabinetry',
    'Kitchen Cabinet Replacement': 'custom_cabinetry',
    'Kitchen Island / Built-ins': 'custom_cabinetry',
    'Other Cabinetry': 'custom_cabinetry'
  };

  function defaultServiceGroup() {
    if (kitchen) return 'custom_cabinetry';
    if (restoration) return 'antique_restoration';
    return 'unspecified';
  }

  function send(name, extra) {
    try {
      if (typeof window.gtag !== 'function') return;
      var selected = form && form.elements.namedItem('project-type');
      var params = {
        send_to: 'G-XZQ389ZLRW',
        transport_type: 'beacon',
        form_id: formId,
        page_type: page,
        service_group: (selected && serviceGroups[selected.value]) || defaultServiceGroup(),
        funnel_version: 'lote4_v2'
      };
      Object.keys(extra || {}).forEach(function (k) { params[k] = extra[k]; });
      window.gtag('event', name, params);
    } catch (_) {}
  }

  function sentRecently() {
    if (confirmed) return true;
    try {
      var at = parseInt(localStorage.getItem(key), 10);
      return at > 0 && (Date.now() - at) < windowMs;
    } catch (_) { return false; }
  }

  function showConfirmation() {
    form.style.display = 'none';
    ok.classList.add('show');
  }

  function blocked(reason) {
    send('form_resubmit_blocked', { block_reason: reason });
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var cta = a.getAttribute('data-bwf-quote-cta');
    if (cta) send('bwf_quote_click', { cta_location: cta });

    var href = a.getAttribute('href') || '';
    var name, target;
    if (href.indexOf('tel:') === 0) {
      name = 'phone_click';
      target = href.slice(4);
    } else if (href.indexOf('sms:') === 0) {
      name = 'sms_click';
      target = href.slice(4).split('?')[0];
    } else if (href.indexOf('wa.me/') !== -1 || href.indexOf('whatsapp.com') !== -1) {
      name = 'whatsapp_click';
      target = (href.match(/wa\.me\/(\d+)/) || ['', ''])[1];
    } else if (href.indexOf('mailto:') === 0) {
      name = 'email_click';
      target = href.slice(7).split('?')[0];
    }
    if (name) {
      var section = a.closest('[id]');
      send(name, { location: section ? section.id : 'page', target: target, page: page });
    }
  }, true);

  if (!form || !ok) return;

  // Keep only the short reference in the customer's draft. A click is not a lead.
  // Match the paid landing URL on this page only, without saving visitor data.
  async function showRestorationReference() {
    if (page !== 'home' || window.navigator.globalPrivacyControl === true ||
        window.navigator.doNotTrack === '1') return;
    var params = new URLSearchParams(window.location.search);
    function single(key) {
      var values = params.getAll(key);
      return values.length === 1 ? values[0] : '';
    }
    if (single('utm_source') !== 'chatgpt' || single('utm_medium') !== 'paid' ||
        single('utm_campaign') !== 'bwf_antique_restoration_orlando_test') return;

    var ref = 'GPT-R';
    var ad = single('utm_content');
    // Fingerprints of the two public ad parameters, never the visitor's click ID.
    if (/^ad_[0-9a-f]{32}$/.test(ad) && window.crypto && window.crypto.subtle && window.TextEncoder) {
      try {
        var hash = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(ad));
        var key = Array.from(new Uint8Array(hash), function (b) {
          return b.toString(16).padStart(2, '0');
        }).join('');
        if (key === '0f83dc08c0464c11519bffca6b9625b0bb748c2ada8b1fa3937b676d77c7c358') ref = 'GPT-A'; // Antiques
        if (key === 'f74bc9543c58f02ea8ad4c1490376a65f622f914a9e80e79c040cf2915152723') ref = 'GPT-B'; // Heirlooms
      } catch (_) { /* Keep the campaign reference if the browser cannot resolve the ad. */ }
    }

    document.querySelectorAll('a[href^="tel:"] + .bwf-call-ref').forEach(function (note) {
      note.textContent = 'Mention ' + ref + ' when calling.';
      note.hidden = false;
      note.previousElementSibling.setAttribute('aria-describedby', note.id);
    });
    document.querySelectorAll('a[href^="https://wa.me/"][data-bwf-contact]').forEach(function (link) {
      var url = new URL(link.href);
      var draft = url.searchParams.get('text');
      if (!draft) return;
      url.searchParams.set('text', draft + ' (Ref. ' + ref + ')');
      url.search = url.searchParams.toString().replace(/\+/g, '%20');
      link.href = url.href;
    });
  }
  showRestorationReference().catch(function () { /* Leave the original contact links usable. */ });

  // Restoration only. This optional, unnamed checkbox is never sent with the quote.
  var notice = document.getElementById('bwf-restoration-measurement');
  var consent = document.getElementById('bwf-ads-consent');
  var projectField = form.elements.namedItem('project-type');
  var pixelId = notice && notice.getAttribute('data-pixel');
  // Lote 4: the 3-field forms no longer ask for project type, so the optional
  // ChatGPT Ads measurement lives on the furniture restoration page, where every
  // request is a restoration request. The original project-type rule is kept for
  // any form that still has that field.
  function eligible(project) {
    var restorationRequest = restoration ||
      (!!projectField && project === 'Antique Furniture Restoration');
    return restorationRequest &&
      !!pixelId && !!consent && window.location.protocol === 'https:' &&
      /^(www\.)?brandtwf\.com$/.test(window.location.hostname) &&
      window.navigator.globalPrivacyControl !== true && window.navigator.doNotTrack !== '1';
  }
  function updateNotice() {
    notice.hidden = !eligible(projectField ? projectField.value : '');
    if (notice.hidden) consent.checked = false;
  }
  if (notice && consent && (projectField || restoration)) {
    consent.checked = false;
    updateNotice();
    if (projectField) projectField.addEventListener('change', updateNotice);
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) consent.checked = false;
      updateNotice();
    });
  }

  // Never initialize the SDK on a visit, failed POST or unchecked form.
  // One guarded success path, one standard lead event, no manual user fields.
  function measureRestoration() {
    try {
      if (!eligible(projectField ? projectField.value : '') || !consent.checked ||
          notice.hidden || window.oaiq) return;
      var q = function () { q.q.push(arguments); };
      q.q = [];
      window.oaiq = q;
      q('consent', true);
      q('init', { pixelId: pixelId });
      var options = {};
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        options.event_id = window.crypto.randomUUID();
      }
      q('measure', 'lead_created', { type: 'customer_action' }, options);
      var sdk = document.createElement('script');
      sdk.async = true;
      sdk.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
      document.head.appendChild(sdk);
    } catch (_) { /* Measurement must never block a quote. */ }
  }

  // Preserve the existing, shared 24-hour lock, including reloads and both pages.
  if (sentRecently()) {
    var p = ok.querySelector('p');
    if (p) p.textContent = 'We already have your request from today. Need to add something? Call or text (689) 250-1209.';
    showConfirmation();
    blocked('recent_submission_on_load');
  }

  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    if (sentRecently() && form.style.display !== 'none') {
      var p = ok.querySelector('p');
      if (p) p.textContent = 'We already have your request from today. Need to add something? Call or text (689) 250-1209.';
      showConfirmation();
      blocked('recent_submission_on_restore');
    }
    checkView();
  });

  var firstField = form.querySelector('[name="name"], [name="first-name"]');
  function checkView() {
    if (viewed || document.hidden || form.style.display === 'none' || !firstField) return;
    var rect = firstField.getBoundingClientRect();
    var visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    if (!rect.height || visibleHeight < rect.height / 2 || rect.right <= 0 || rect.left >= window.innerWidth) return;
    for (var el = firstField; el; el = el.parentElement) {
      var style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return;
    }
    viewed = true;
    send('bwf_form_view');
    if (viewObserver) viewObserver.disconnect();
    if (revealObserver) revealObserver.disconnect();
    window.removeEventListener('scroll', checkView);
    window.removeEventListener('resize', checkView);
    document.removeEventListener('visibilitychange', checkView);
    document.removeEventListener('transitionend', checkView, true);
    document.removeEventListener('animationend', checkView, true);
  }
  var viewObserver;
  var revealObserver;
  if (firstField && !sentRecently()) {
    if ('IntersectionObserver' in window) {
      viewObserver = new IntersectionObserver(checkView, { threshold: [0, 0.5, 1] });
      viewObserver.observe(firstField);
    }
    if ('MutationObserver' in window) {
      revealObserver = new MutationObserver(checkView);
      for (var parent = firstField; parent; parent = parent.parentElement) {
        revealObserver.observe(parent, { attributes: true, attributeFilter: ['class', 'style'] });
      }
    }
    window.addEventListener('scroll', checkView, { passive: true });
    window.addEventListener('resize', checkView);
    document.addEventListener('visibilitychange', checkView);
    document.addEventListener('transitionend', checkView, true);
    document.addEventListener('animationend', checkView, true);
    checkView();
  }

  function editable(target) { return target && fields.indexOf(target.name) !== -1; }
  function recordInput(e) {
    if (!editable(e.target)) return;
    delete invalidFields[e.target.name];
    var hasVal = e.target.type === 'file'
      ? (e.target.files && e.target.files.length > 0)
      : !!String(e.target.value).trim();
    if (started || sentRecently() || !hasVal) return;
    checkView();
    started = true;
    send('bwf_form_start', { field_name: e.target.name });
  }
  form.addEventListener('input', recordInput);
  form.addEventListener('change', recordInput);

  form.addEventListener('invalid', function (e) {
    var field = e.target;
    if (!editable(field)) return;
    var validity = field.validity;
    var code = validity.valueMissing ? 'required' : validity.typeMismatch ? 'type_mismatch' :
      validity.patternMismatch ? 'pattern_mismatch' : 'invalid';
    if (invalidFields[field.name] === code) return;
    invalidFields[field.name] = code;
    send('bwf_form_error', { error_type: 'validation', error_code: code, field_name: field.name });
  }, true);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) { blocked('in_flight'); return; }
    if (sentRecently()) { showConfirmation(); blocked('recent_submission'); return; }
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var honey = form.elements.namedItem('bot-field');
    if (honey && honey.value.trim()) { showConfirmation(); return; }

    sending = true;
    attempts += 1;
    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = 'Sending...';
    var photoInput = form.elements.namedItem('photo');
    var photoCount = (photoInput && photoInput.files) ? photoInput.files.length : 0;
    send('bwf_form_submit', { attempt_number: attempts, photo_count: photoCount });

    var subject = form.querySelector('#bwf-subject');
    function value(n) { var field = form.elements.namedItem(n); return field ? field.value : ''; }
    if (subject) {
      var fullName = value('name') || (value('first-name') + ' ' + value('last-name')).trim();
      var prefix = kitchen ? 'Kitchen quote — ' : restoration ? 'Furniture restoration quote — ' : 'Quote — ';
      subject.value = prefix + fullName + (photoCount ? ' (' + photoCount + ' photo' + (photoCount > 1 ? 's' : '') + ')' : '');
    }

    var httpStatus = 0;
    var isMultipart = (form.getAttribute('enctype') || '').toLowerCase() === 'multipart/form-data';
    var measureThisRequest = false;
    Promise.resolve().then(function () {
      var payload = new FormData(form);
      try {
        measureThisRequest = eligible(payload.get('project-type')) && consent.checked && !notice.hidden;
      } catch (_) { /* Preserve the quote even if optional measurement is unavailable. */ }
      if (isMultipart) {
        return fetch('/', { method: 'POST', body: payload });
      }
      return fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(payload).toString()
      });
    }).then(function (response) {
      if (!response.ok) { httpStatus = response.status; throw new Error('form_http_error'); }
      confirmed = true;
      sending = false;
      try { localStorage.setItem(key, String(Date.now())); } catch (_) {}
      showConfirmation();
      if (measureThisRequest && !response.redirected) measureRestoration();
      send('generate_lead', {
        event_category: 'contact_form',
        event_label: kitchen ? 'bwf_kitchen_landing' : restoration ? 'bwf_restoration_landing' : 'bwf_quote_request',
        value: 1,
        photo_count: photoCount
      });
    }).catch(function () {
      if (confirmed) return;
      sending = false;
      if (btn) btn.disabled = false;
      if (btnText) btnText.textContent = originalButtonText;
      send('bwf_form_error', {
        error_type: httpStatus ? 'http' : 'network',
        error_code: httpStatus ? 'http_' + httpStatus : 'request_failed',
        attempt_number: attempts
      });
      alert('Error sending. Please call or text (689) 250-1209 or email brandtwoodfinishing@gmail.com');
    });
  });
})();
