// Home Improvement Rebate Finder — sign-up form
(function () {
  'use strict';

  const STATES = [
    ['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],
    ['CT','Connecticut'],['DE','Delaware'],['DC','District of Columbia'],['FL','Florida'],['GA','Georgia'],
    ['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],
    ['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],
    ['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],
    ['NE','Nebraska'],['NV','Nevada'],['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],
    ['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],['OK','Oklahoma'],
    ['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],
    ['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],
    ['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming']
  ];
  const HEAR_CAP = 14000;

  const form = document.getElementById('register-form');
  const stateSelect = document.getElementById('state');
  const panels = Array.from(form.querySelectorAll('.step-panel'));
  const progress = Array.from(form.querySelectorAll('.progress li'));
  const btnBack = document.getElementById('btn-back');
  const btnNext = document.getElementById('btn-next');
  const btnSubmit = document.getElementById('btn-submit');
  const alertBox = document.getElementById('form-alert');
  let step = 1;

  STATES.forEach(([code, name]) => stateSelect.add(new Option(name, code)));

  // ---------- Step navigation ----------
  function showStep(n, initial) {
    step = n;
    panels.forEach(p => { p.hidden = Number(p.dataset.step) !== n; });
    progress.forEach((li, i) => {
      li.classList.toggle('done', i + 1 < n);
      li.classList.toggle('current', i + 1 === n);
    });
    btnBack.hidden = n === 1;
    btnNext.hidden = n === panels.length;
    btnSubmit.hidden = n !== panels.length;
    hideAlert();
    if (initial) return;
    const first = panels[n - 1].querySelector('input:not([type=hidden]), select');
    if (first) first.focus({ preventScroll: true });
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  btnNext.addEventListener('click', () => { if (validateStep(step)) showStep(step + 1); });
  btnBack.addEventListener('click', () => showStep(step - 1));

  // ---------- Validation ----------
  const digits = s => s.replace(/\D/g, '');
  const rules = {
    zip: v => /^\d{5}$/.test(v.trim()),
    email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
    phone: v => v.trim() === '' || digits(v).replace(/^1/, '').length === 10,
    first_name: v => v.trim().length > 0,
    last_name: v => v.trim().length > 0,
    street: v => v.trim().length > 3,
    city: v => v.trim().length > 1,
    // Phone or text needs a phone number
    contact_pref: v => v === 'email' || digits(form.phone.value).replace(/^1/, '').length === 10
  };

  function setInvalid(el, bad) { el.classList.toggle('invalid', bad); }

  function validateStep(n) {
    const panel = panels[n - 1];
    let firstBad = null;

    panel.querySelectorAll('.field').forEach(field => {
      const input = field.querySelector('input, select');
      if (!input) return;
      const rule = rules[input.name];
      let ok = rule ? rule(input.value) : (!input.required || input.value !== '');
      setInvalid(field, !ok);
      input.setAttribute('aria-invalid', String(!ok));
      if (!ok && !firstBad) firstBad = input;
    });

    panel.querySelectorAll('.group').forEach(group => {
      const inputs = group.querySelectorAll('input');
      const ok = Array.from(inputs).some(i => i.checked);
      setInvalid(group, !ok);
      if (!ok && !firstBad) firstBad = inputs[0];
    });

    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  // Clear an error as soon as the person fixes it
  form.addEventListener('input', e => {
    const holder = e.target.closest('.field, .group');
    if (holder && holder.classList.contains('invalid')) holder.classList.remove('invalid');
  });
  form.addEventListener('change', e => {
    const holder = e.target.closest('.group');
    if (holder) holder.classList.remove('invalid');
    if (e.target.name === 'timing') {
      document.getElementById('started-warn').hidden = e.target.value !== 'already_started';
    }
  });

  // Only digits in ZIP
  document.getElementById('zip').addEventListener('input', e => { e.target.value = digits(e.target.value).slice(0, 5); });

  // "Not sure yet" and specific upgrades are mutually exclusive
  form.addEventListener('change', e => {
    if (e.target.name !== 'upgrades') return;
    const boxes = form.querySelectorAll('input[name=upgrades]');
    if (e.target.value === 'not_sure' && e.target.checked) {
      boxes.forEach(b => { if (b !== e.target) b.checked = false; });
    } else if (e.target.checked) {
      form.querySelector('input[value=not_sure]').checked = false;
    }
    updateEstimate();
  });

  // ---------- Live estimate ----------
  const money = n => '$' + n.toLocaleString('en-US');
  function updateEstimate() {
    const picked = Array.from(form.querySelectorAll('input[name=upgrades]:checked'));
    const lines = document.getElementById('estimate-lines');
    const total = document.getElementById('estimate-total');
    const sub = document.getElementById('estimate-sub');
    lines.innerHTML = '';

    let hear = 0;
    picked.forEach(b => {
      const label = b.closest('label').querySelector('.u-text').firstChild.textContent.trim();
      const cap = Number(b.dataset.cap || 0);
      hear += cap;
      const li = document.createElement('li');
      const name = document.createElement('span'); name.textContent = label;
      const amt = document.createElement('strong'); amt.textContent = cap ? money(cap) : 'We’ll check';
      li.append(name, amt);
      lines.append(li);
    });

    const sum = Math.min(hear, HEAR_CAP);
    total.textContent = money(sum);

    if (!picked.length) {
      lines.innerHTML = '<li class="empty">No projects picked yet</li>';
      sub.textContent = 'Pick projects in step 2 to see your estimate.';
    } else if (sum === 0) {
      sub.textContent = 'We’ll check every program for your address.';
    } else if (hear > HEAR_CAP) {
      sub.textContent = 'Capped at $14,000, the most one home can get from these rebates.';
    } else {
      sub.textContent = 'The most you could get for what you picked.';
    }
  }

  // ---------- Submit ----------
  function showAlert(msg) { alertBox.textContent = msg; alertBox.classList.add('show'); }
  function hideAlert() { alertBox.classList.remove('show'); alertBox.textContent = ''; }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!validateStep(step)) return;

    const data = Object.fromEntries(new FormData(form).entries());
    data.upgrades = Array.from(form.querySelectorAll('input[name=upgrades]:checked')).map(b => b.value);
    data.consent = form.querySelector('input[name=consent]').checked;
    data.wants_help = form.querySelector('input[name=wants_help]').checked;

    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Sending…';
    hideAlert();

    try {
      const res = await fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) throw new Error(body.error || 'Something went wrong. Please try again.');

      form.hidden = true;
      document.getElementById('success-name').textContent = data.first_name.trim();
      const success = document.getElementById('success');
      success.hidden = false;
      success.focus();
      success.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      showAlert(err.message && !/fetch|network|JSON/i.test(err.message)
        ? err.message
        : 'We couldn’t reach our server. Check your connection and try again.');
    } finally {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Send my savings report';
    }
  });

  // Fill in the ZIP code if they typed it on the home page
  const zipParam = new URLSearchParams(location.search).get('zip');
  if (zipParam && /^\d{5}$/.test(zipParam)) document.getElementById('zip').value = zipParam;

  showStep(1, true);
})();
