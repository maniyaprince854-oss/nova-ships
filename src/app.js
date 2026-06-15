/* ===========================
   Nova CRM — Application Logic
   =========================== */

'use strict';

// ── State ──────────────────────────────────────────────────────────────────

let db = JSON.parse(localStorage.getItem('nova-crm') || '{"customers":[]}');
let editingId = null;
let profileId = null;
let activityCustomerId = null;
let currentNav = 'dashboard';
let selectedNoteImage = null;

// ── Constants ──────────────────────────────────────────────────────────────

const STATUSES = {
  lead:        'New lead',
  contacted:   'Contacted',
  interested:  'Interested',
  negotiation: 'Negotiation',
  customer:    'Customer',
  inactive:    'Inactive'
};

const STATUS_CLASS = {
  lead:        's-lead',
  contacted:   's-contacted',
  interested:  's-interested',
  negotiation: 's-negotiation',
  customer:    's-customer',
  inactive:    's-inactive'
};

const AVATAR_BG  = ['#E6F1FB','#EAF3DE','#EEEDFE','#FAEEDA','#E1F5EE','#FBEAF0'];
const AVATAR_TXT = ['#185FA5','#3B6D11','#534AB7','#633806','#0F6E56','#993556'];

const ACTIVITY_COLORS = {
  Call:       '#185FA5',
  Meeting:    '#3B6D11',
  Email:      '#854F0B',
  'Follow-up':'#633806',
  WhatsApp:   '#0F6E56',
  Deadline:   '#A32D2D',
  Other:      '#534AB7'
};

// ── Persistence ────────────────────────────────────────────────────────────

function save() {
  localStorage.setItem('nova-crm', JSON.stringify(db));
}

// ── Helpers ────────────────────────────────────────────────────────────────

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}

function avatarStyle(id, size = 44) {
  const i = id.charCodeAt(id.length - 1) % AVATAR_BG.length;
  return `width:${size}px;height:${size}px;border-radius:50%;` +
    `background:${AVATAR_BG[i]};color:${AVATAR_TXT[i]};` +
    `display:flex;align-items:center;justify-content:center;` +
    `font-size:${Math.round(size / 3)}px;font-weight:500;flex-shrink:0;`;
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateShort(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function isOverdue(d) {
  if (!d) return false;
  const dt = new Date(d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dt < today;
}

function isDueThisWeek(d) {
  if (!d) return false;
  const dt = new Date(d);
  const now = new Date();
  const diff = (dt - now) / 86400000;
  return diff >= -1 && diff <= 7;
}

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function handleNoteImageSelect(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    selectedNoteImage = e.target.result;
    const preview = document.getElementById('note-img-preview');
    const container = document.getElementById('note-img-preview-container');
    if (preview && container) {
      preview.src = selectedNoteImage;
      container.style.display = 'block';
    }
  };
  reader.readAsDataURL(file);
}

function clearNoteImage() {
  selectedNoteImage = null;
  const input = document.getElementById('note-img-input');
  if (input) input.value = '';
  const container = document.getElementById('note-img-preview-container');
  if (container) container.style.display = 'none';
}

function previewImage(src) {
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox-modal').classList.remove('hidden');
}

// ── Navigation ─────────────────────────────────────────────────────────────

function switchNav(page) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  currentNav = page;

  const navEl = document.getElementById('nav-' + page);
  if (navEl) navEl.classList.add('active');
  document.getElementById('page-' + page).classList.add('active');

  const titles = {
    dashboard: 'Dashboard',
    customers:  'Customers',
    followups:  'Follow-ups',
    settings:   'Settings',
    profile:    'Customer profile'
  };
  document.getElementById('page-title').textContent = titles[page] || '';

  const showAdd    = page === 'customers' || page === 'dashboard';
  const showSearch = page !== 'profile' && page !== 'settings';
  document.getElementById('add-btn').style.display    = showAdd    ? 'flex' : 'none';
  document.getElementById('search-toggle-btn').style.display = showSearch ? 'flex' : 'none';

  if (page === 'dashboard') renderDashboard();
  if (page === 'customers') renderCustomers();
  if (page === 'followups') renderFollowups();
  if (page === 'settings')  renderSettings();
}

function toggleSearch() {
  const el = document.getElementById('search-expanded');
  if (el.style.display === 'none') {
    el.style.display = 'block';
    el.querySelector('input').focus();
  } else {
    el.style.display = 'none';
  }
}

function globalSearch(q) {
  if (!q) return;
  switchNav('customers');
  document.getElementById('cust-search').value = q;
  renderCustomers();
}

// ── Dashboard ──────────────────────────────────────────────────────────────

function renderDashboard() {
  const custs = db.customers;
  const now = new Date();

  const thisMonth = custs.filter(c => {
    const d = new Date(c.createdAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const dueFollowups = custs.filter(c => c.followupDate && isDueThisWeek(c.followupDate));
  const customers    = custs.filter(c => c.status === 'customer');

  document.getElementById('m-total').textContent     = custs.length;
  document.getElementById('m-new').textContent       = thisMonth.length;
  document.getElementById('m-followups').textContent = dueFollowups.length;
  document.getElementById('m-customers').textContent = customers.length;

  // Status bars
  const counts = {};
  custs.forEach(c => { counts[c.status] = (counts[c.status] || 0) + 1; });
  const bars = Object.entries(STATUSES).map(([k, v]) => {
    const cnt = counts[k] || 0;
    const pct = custs.length ? Math.round(cnt / custs.length * 100) : 0;
    return `<div style="margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
        <span style="color:var(--color-text-secondary)">${esc(v)}</span>
        <span style="font-weight:500;color:var(--color-text-primary)">${cnt}</span>
      </div>
      <div style="background:var(--color-background-secondary);border-radius:4px;height:6px;">
        <div style="background:var(--brand);height:6px;border-radius:4px;width:${pct}%;"></div>
      </div>
    </div>`;
  }).join('');
  document.getElementById('status-bars').innerHTML = bars ||
    '<div style="color:var(--color-text-secondary);font-size:13px;">No data yet.</div>';

  // Upcoming follow-ups
  const fupHtml = dueFollowups.slice(0, 3).map(c => followupCardHTML(c)).join('');
  document.getElementById('dash-followups').innerHTML = fupHtml ||
    '<div class="empty-state"><i class="ti ti-check" aria-hidden="true"></i>No upcoming follow-ups</div>';

  // Recent customers
  const recent = [...custs].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  document.getElementById('dash-recent').innerHTML = recent.map(c => miniCustomerCardHTML(c)).join('') ||
    '<div class="empty-state"><i class="ti ti-users" aria-hidden="true"></i>No customers yet</div>';
}

// ── Customers ──────────────────────────────────────────────────────────────

function renderCustomers() {
  const q = (document.getElementById('cust-search')?.value || '').toLowerCase();
  const activeFilter = document.querySelector('.filter-chip.active')?.dataset?.status || 'all';

  let custs = db.customers;
  if (activeFilter !== 'all') custs = custs.filter(c => c.status === activeFilter);
  if (q) custs = custs.filter(c =>
    c.name.toLowerCase().includes(q) ||
    (c.phone  || '').includes(q) ||
    (c.company|| '').toLowerCase().includes(q) ||
    (c.city   || '').toLowerCase().includes(q) ||
    (c.address|| '').toLowerCase().includes(q) ||
    (c.tags   || []).some(t => t.toLowerCase().includes(q)) ||
    (c.status || '').includes(q)
  );

  // Render filter chips
  const filterRow = document.getElementById('filter-row');
  const chips = [
    ['all',        'All'],
    ['lead',       'Leads'],
    ['interested', 'Interested'],
    ['negotiation','Negotiation'],
    ['customer',   'Customers'],
    ['inactive',   'Inactive']
  ];
  filterRow.innerHTML = chips.map(([k, v]) =>
    `<button class="filter-chip ${activeFilter === k ? 'active' : ''}" data-status="${k}" onclick="setFilter('${k}')">${v}</button>`
  ).join('');

  // Render list
  const list = document.getElementById('customer-list');
  if (!custs.length) {
    list.innerHTML = `<div class="empty-state">
      <i class="ti ti-users" aria-hidden="true"></i>
      ${db.customers.length ? 'No matches found' : 'No customers yet — tap + to add one'}
    </div>`;
    return;
  }

  list.innerHTML = custs.map(c => `
    <div class="customer-card" onclick="openProfile('${c.id}')">
      <div style="${avatarStyle(c.id)}">${getInitials(c.name)}</div>
      <div class="cust-info">
        <div class="cust-name">${esc(c.name)}</div>
        <div class="cust-company">${esc(c.company || '—')}</div>
        <div class="cust-meta">
          <span class="status-tag ${STATUS_CLASS[c.status]}">${STATUSES[c.status]}</span>
          ${(c.tags || []).slice(0, 2).map(t => `<span class="tag">${esc(t)}</span>`).join('')}
        </div>
      </div>
      <div class="cust-actions">
        <button class="quick-btn" onclick="event.stopPropagation();callCustomer('${esc(c.phone)}')" aria-label="Call">
          <i class="ti ti-phone" aria-hidden="true"></i>
        </button>
        ${c.wa ? `<button class="quick-btn" onclick="event.stopPropagation();waCustomer('${esc(c.wa)}')" aria-label="WhatsApp">
          <i class="ti ti-brand-whatsapp" aria-hidden="true"></i>
        </button>` : ''}
        ${c.followupDate ? `<span class="follow-date">${fmtDateShort(c.followupDate)}</span>` : ''}
      </div>
    </div>
  `).join('');
}

function setFilter(status) {
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  document.querySelector(`.filter-chip[data-status="${status}"]`)?.classList.add('active');
  renderCustomers();
}

function miniCustomerCardHTML(c) {
  return `<div class="customer-card" onclick="openProfile('${c.id}')">
    <div style="${avatarStyle(c.id)}">${getInitials(c.name)}</div>
    <div class="cust-info">
      <div class="cust-name">${esc(c.name)}</div>
      <div class="cust-company">${esc(c.company || c.phone)}</div>
      <div class="cust-meta">
        <span class="status-tag ${STATUS_CLASS[c.status]}">${STATUSES[c.status]}</span>
      </div>
    </div>
    <div class="cust-actions">
      <span class="follow-date">${c.followupDate ? fmtDateShort(c.followupDate) : ''}</span>
    </div>
  </div>`;
}

// ── Follow-ups ─────────────────────────────────────────────────────────────

function renderFollowups() {
  const custs = db.customers
    .filter(c => c.followupDate)
    .sort((a, b) => new Date(a.followupDate) - new Date(b.followupDate));

  const overdue  = custs.filter(c => isOverdue(c.followupDate));
  const upcoming = custs.filter(c => !isOverdue(c.followupDate));

  let html = '';

  if (overdue.length) {
    html += `<div style="font-size:12px;font-weight:500;color:#A32D2D;margin:0 0 8px;padding:4px 0;">Overdue (${overdue.length})</div>`;
    html += overdue.map(c => followupCardHTML(c)).join('');
  }

  if (upcoming.length) {
    html += `<div style="font-size:12px;font-weight:500;color:var(--color-text-secondary);margin:${overdue.length ? '16px' : 0} 0 8px;padding:4px 0;">Upcoming</div>`;
    html += upcoming.map(c => followupCardHTML(c)).join('');
  }

  if (!custs.length) {
    html = `<div class="empty-state"><i class="ti ti-calendar" aria-hidden="true"></i>No follow-ups scheduled</div>`;
  }

  document.getElementById('followup-list').innerHTML = html;
}

function followupCardHTML(c) {
  const d = new Date(c.followupDate);
  const overdue = isOverdue(c.followupDate);
  return `<div class="followup-item ${overdue ? 'overdue' : ''}" onclick="openProfile('${c.id}')">
    <div class="followup-date-badge">
      <div class="day">${d.getDate()}</div>
      <div class="month">${d.toLocaleString('en', { month: 'short' })}</div>
    </div>
    <div class="followup-content">
      <div class="followup-cust">${esc(c.name)}</div>
      <div class="followup-note">${esc(c.company || c.phone)}</div>
      ${overdue
        ? '<span class="followup-type" style="background:#FCEBEB;color:#A32D2D;">Overdue</span>'
        : '<span class="followup-type">Follow-up</span>'}
    </div>
    <div style="font-size:12px;color:var(--color-text-secondary);padding-top:4px;">
      <span class="status-tag ${STATUS_CLASS[c.status]}">${STATUSES[c.status]}</span>
    </div>
  </div>`;
}

// ── Settings ───────────────────────────────────────────────────────────────

function renderSettings() {
  const data = localStorage.getItem('nova-crm') || '{}';
  document.getElementById('storage-info').textContent =
    (new Blob([data]).size / 1024).toFixed(1) + ' KB used';
}

// ── Customer Profile ───────────────────────────────────────────────────────

function openProfile(id) {
  profileId = id;
  const c = db.customers.find(x => x.id === id);
  if (!c) return;

  document.getElementById('profile-content').innerHTML = buildProfileHTML(c);

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-profile').classList.add('active');
  document.getElementById('page-title').textContent = 'Customer profile';
  document.getElementById('add-btn').style.display = 'none';
  document.getElementById('search-toggle-btn').style.display = 'none';
  currentNav = 'profile';
}

function buildProfileHTML(c) {
  return `
    <button class="back-btn" onclick="goBack()">
      <i class="ti ti-arrow-left" aria-hidden="true"></i>Back
    </button>

    <div class="profile-hero">
      <div class="profile-top">
        <div style="${avatarStyle(c.id, 64)}">${getInitials(c.name)}</div>
        <div style="flex:1;min-width:0;">
          <div class="profile-name">${esc(c.name)}</div>
          <div class="profile-company">${esc(c.company || 'Individual')}</div>
          <div style="margin-top:6px;">
            <span class="status-tag ${STATUS_CLASS[c.status]}">${STATUSES[c.status]}</span>
          </div>
        </div>
        <button class="icon-btn" onclick="openEditModal('${c.id}')" aria-label="Edit">
          <i class="ti ti-edit" aria-hidden="true"></i>
        </button>
      </div>
      <div class="profile-actions-row">
        <button class="action-btn" onclick="callCustomer('${esc(c.phone)}')">
          <i class="ti ti-phone" aria-hidden="true"></i>Call
        </button>
        ${c.wa ? `<button class="action-btn" onclick="waCustomer('${esc(c.wa)}')">
          <i class="ti ti-brand-whatsapp" aria-hidden="true"></i>WhatsApp
        </button>` : ''}
        ${c.email ? `<button class="action-btn" onclick="emailCustomer('${esc(c.email)}')">
          <i class="ti ti-mail" aria-hidden="true"></i>Email
        </button>` : ''}
      </div>
    </div>

    <div class="info-card">
      <h3>Contact details</h3>
      ${c.phone   ? `<div class="info-row"><span class="info-label"><i class="ti ti-phone" aria-hidden="true"></i>Mobile</span><span class="info-val">${esc(c.phone)}</span></div>` : ''}
      ${c.wa      ? `<div class="info-row"><span class="info-label"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i>WhatsApp</span><span class="info-val">${esc(c.wa)}</span></div>` : ''}
      ${c.email   ? `<div class="info-row"><span class="info-label"><i class="ti ti-mail" aria-hidden="true"></i>Email</span><span class="info-val" style="word-break:break-all;">${esc(c.email)}</span></div>` : ''}
      ${c.address ? `<div class="info-row"><span class="info-label"><i class="ti ti-map-pin" aria-hidden="true"></i>Address</span><span class="info-val">${esc(c.address)}${c.city ? ', ' + esc(c.city) : ''}</span></div>` : ''}
      <div class="info-row">
        <span class="info-label"><i class="ti ti-calendar" aria-hidden="true"></i>Added</span>
        <span class="info-val">${fmtDate(c.createdAt)}</span>
      </div>
      ${c.followupDate ? `<div class="info-row">
        <span class="info-label"><i class="ti ti-clock" aria-hidden="true"></i>Follow-up</span>
        <span class="info-val" style="${isOverdue(c.followupDate) ? 'color:#A32D2D;font-weight:500;' : ''}">
          ${fmtDateShort(c.followupDate)}${isOverdue(c.followupDate) ? ' (overdue)' : ''}
        </span>
      </div>` : ''}
      ${(c.tags || []).length ? `<div class="info-row">
        <span class="info-label"><i class="ti ti-tag" aria-hidden="true"></i>Tags</span>
        <span class="info-val" style="display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;">
          ${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}
        </span>
      </div>` : ''}
    </div>

    <div class="info-card">
      <h3>Notes</h3>
      <div id="notes-list">${renderNotesHTML(c)}</div>
      <div id="note-img-preview-container" style="display:none; position:relative; margin-top:8px; margin-bottom:8px; width:fit-content;">
        <img id="note-img-preview" src="" style="max-height:80px; border-radius:6px; display:block;" />
        <button onclick="clearNoteImage()" style="position:absolute; top:-6px; right:-6px; background:#A32D2D; color:#fff; border:none; border-radius:50%; width:18px; height:18px; display:flex; align-items:center; justify-content:center; font-size:10px; cursor:pointer;" aria-label="Clear image">&times;</button>
      </div>
      <div class="note-input-area" style="position:relative; align-items:flex-end; gap:6px;">
        <input type="file" id="note-img-input" accept="image/*" style="display:none;" onchange="handleNoteImageSelect(this)" />
        <button class="quick-btn" onclick="document.getElementById('note-img-input').click()" style="height:36px; width:36px; border-radius:8px; margin:0; display:flex; align-items:center; justify-content:center;" aria-label="Attach Image">
          <i class="ti ti-photo" aria-hidden="true" style="font-size:18px;"></i>
        </button>
        <textarea id="note-input" placeholder="Add a note..." style="margin:0;"></textarea>
        <button class="note-send" onclick="addNote('${c.id}')" aria-label="Add note" style="height:36px; width:36px; margin:0;">
          <i class="ti ti-send" aria-hidden="true"></i>
        </button>
      </div>
    </div>

    <div class="info-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;">Activities</h3>
        <button class="section-link" onclick="openActivityModal('${c.id}')">+ Add</button>
      </div>
      <div id="activity-list">${renderActivitiesHTML(c)}</div>
    </div>

    <div style="margin-bottom:8px;">
      <button class="btn-secondary" onclick="deleteCustomer('${c.id}')" style="color:#A32D2D;border-color:#F09595;margin-top:0;">
        <i class="ti ti-trash" aria-hidden="true"></i> Delete customer
      </button>
    </div>
  `;
}

function goBack() {
  switchNav(profileId ? 'customers' : 'dashboard');
}

// ── Notes ──────────────────────────────────────────────────────────────────

function renderNotesHTML(c) {
  if (!(c.notes || []).length) {
    return '<div style="color:var(--color-text-secondary);font-size:13px;padding:8px 0;">No notes yet.</div>';
  }
  return [...(c.notes || [])]
    .sort((a, b) => b.ts - a.ts)
    .map(n => `
      <div class="note-item">
        <div class="note-header">
          <span class="note-time">${fmtDate(n.ts)}</span>
          <button class="note-action-btn" onclick="deleteNote('${c.id}','${n.id}')" aria-label="Delete note">
            <i class="ti ti-trash" aria-hidden="true"></i>
          </button>
        </div>
        ${n.text ? `<div class="note-text">${esc(n.text)}</div>` : ''}
        ${n.image ? `<img src="${n.image}" class="note-img" onclick="previewImage('${n.image}')" style="max-width:100%; max-height:200px; object-fit:cover; border-radius:8px; margin-top:8px; cursor:pointer; display:block;" alt="Note image" />` : ''}
      </div>
    `).join('');
}

function addNote(custId) {
  const input = document.getElementById('note-input');
  const text  = input.value.trim();
  if (!text && !selectedNoteImage) return;
  const c = db.customers.find(x => x.id === custId);
  if (!c) return;
  if (!c.notes) c.notes = [];
  c.notes.push({ id: uid(), text, image: selectedNoteImage, ts: Date.now() });
  save();
  input.value = '';
  clearNoteImage();
  document.getElementById('notes-list').innerHTML = renderNotesHTML(c);
}

function deleteNote(custId, noteId) {
  const c = db.customers.find(x => x.id === custId);
  if (!c) return;
  c.notes = (c.notes || []).filter(n => n.id !== noteId);
  save();
  document.getElementById('notes-list').innerHTML = renderNotesHTML(c);
}

// ── Activities ─────────────────────────────────────────────────────────────

function renderActivitiesHTML(c) {
  const acts = [...(c.activities || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
  if (!acts.length) {
    return '<div style="color:var(--color-text-secondary);font-size:13px;padding:8px 0;">No activities recorded.</div>';
  }
  return acts.map(a => `
    <div class="activity-item">
      <div class="activity-dot" style="background:${ACTIVITY_COLORS[a.type] || '#888'}"></div>
      <div class="activity-content">
        <div class="activity-text"><strong>${esc(a.type)}</strong>${a.note ? ' — ' + esc(a.note) : ''}</div>
        <div class="activity-time">${fmtDateShort(a.date)}</div>
      </div>
      <button class="note-action-btn" onclick="deleteActivity('${c.id}','${a.id}')" aria-label="Delete activity">
        <i class="ti ti-trash" aria-hidden="true"></i>
      </button>
    </div>
  `).join('');
}

function openActivityModal(custId) {
  activityCustomerId = custId;
  document.getElementById('fa-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('fa-note').value = '';
  document.getElementById('followup-modal').classList.remove('hidden');
}

function saveActivity() {
  const c = db.customers.find(x => x.id === activityCustomerId);
  if (!c) return;
  const type = document.getElementById('fa-type').value;
  const date = document.getElementById('fa-date').value;
  const note = document.getElementById('fa-note').value.trim();
  if (!date) { alert('Please select a date.'); return; }
  if (!c.activities) c.activities = [];
  c.activities.push({ id: uid(), type, date, note, ts: Date.now() });
  save();
  closeModal('followup-modal');
  document.getElementById('activity-list').innerHTML = renderActivitiesHTML(c);
}

function deleteActivity(custId, actId) {
  const c = db.customers.find(x => x.id === custId);
  if (!c) return;
  c.activities = (c.activities || []).filter(a => a.id !== actId);
  save();
  document.getElementById('activity-list').innerHTML = renderActivitiesHTML(c);
}

// ── Add / Edit Customer ────────────────────────────────────────────────────

function openAddModal() {
  editingId = null;
  document.getElementById('modal-title').textContent = 'Add customer';
  ['f-name','f-phone','f-wa','f-email','f-company','f-address','f-city','f-tags','f-notes']
    .forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('f-status').value   = 'lead';
  document.getElementById('f-followup').value = '';
  document.getElementById('customer-modal').classList.remove('hidden');
}

function openEditModal(id) {
  editingId = id;
  const c = db.customers.find(x => x.id === id);
  if (!c) return;
  document.getElementById('modal-title').textContent = 'Edit customer';
  document.getElementById('f-name').value    = c.name    || '';
  document.getElementById('f-phone').value   = c.phone   || '';
  document.getElementById('f-wa').value      = c.wa      || '';
  document.getElementById('f-email').value   = c.email   || '';
  document.getElementById('f-company').value = c.company || '';
  document.getElementById('f-address').value = c.address || '';
  document.getElementById('f-city').value    = c.city    || '';
  document.getElementById('f-status').value  = c.status  || 'lead';
  document.getElementById('f-followup').value = c.followupDate || '';
  document.getElementById('f-tags').value    = (c.tags || []).join(', ');
  document.getElementById('f-notes').value   = '';
  document.getElementById('customer-modal').classList.remove('hidden');
}

function saveCustomer() {
  const name  = document.getElementById('f-name').value.trim();
  const phone = document.getElementById('f-phone').value.trim();
  if (!name)  { alert('Name is required.');          return; }
  if (!phone) { alert('Mobile number is required.'); return; }

  const tags     = document.getElementById('f-tags').value.split(',').map(t => t.trim()).filter(Boolean);
  const noteText = document.getElementById('f-notes').value.trim();
  const fields   = {
    name,
    phone,
    wa:           document.getElementById('f-wa').value.trim(),
    email:        document.getElementById('f-email').value.trim(),
    company:      document.getElementById('f-company').value.trim(),
    address:      document.getElementById('f-address').value.trim(),
    city:         document.getElementById('f-city').value.trim(),
    status:       document.getElementById('f-status').value,
    followupDate: document.getElementById('f-followup').value,
    tags
  };

  if (editingId) {
    const c = db.customers.find(x => x.id === editingId);
    Object.assign(c, fields);
    if (noteText) {
      if (!c.notes) c.notes = [];
      c.notes.push({ id: uid(), text: noteText, ts: Date.now() });
    }
  } else {
    const c = {
      id: uid(),
      ...fields,
      notes:      noteText ? [{ id: uid(), text: noteText, ts: Date.now() }] : [],
      activities: [],
      createdAt:  Date.now()
    };
    db.customers.push(c);
  }

  save();
  closeModal('customer-modal');

  if (editingId && profileId === editingId) {
    openProfile(editingId);
  } else if (currentNav === 'customers') {
    renderCustomers();
  } else {
    renderDashboard();
  }
}

function deleteCustomer(id) {
  if (!confirm('Delete this customer and all their data?')) return;
  db.customers = db.customers.filter(c => c.id !== id);
  save();
  switchNav('customers');
}

// ── Modals ─────────────────────────────────────────────────────────────────

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// Close modal on overlay click
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.add('hidden');
  }
});

// ── Quick Actions ──────────────────────────────────────────────────────────

function callCustomer(phone) {
  if (phone) window.location.href = 'tel:' + phone.replace(/\s/g, '');
}

function waCustomer(wa) {
  const n = wa.replace(/[^0-9]/g, '');
  window.open('https://wa.me/' + n);
}

function emailCustomer(email) {
  if (email) window.location.href = 'mailto:' + email;
}

// ── Export / Backup / Restore ──────────────────────────────────────────────

function exportCSV() {
  const headers = ['Name','Phone','WhatsApp','Email','Company','Address','City','Status','Follow-up Date','Tags','Created'];
  const rows = db.customers.map(c => [
    c.name, c.phone, c.wa, c.email, c.company,
    c.address, c.city, STATUSES[c.status], c.followupDate,
    (c.tags || []).join(';'), fmtDate(c.createdAt)
  ].map(v => `"${(v || '').replace(/"/g, '""')}"`).join(','));

  const csv  = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = 'nova-crm-export.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function backupData() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = 'nova-crm-backup.json';
  a.click();
  URL.revokeObjectURL(url);
}

function restoreData(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data.customers)) throw new Error('Invalid format');
      db = data;
      save();
      alert('Backup restored! ' + db.customers.length + ' customers loaded.');
      switchNav('dashboard');
    } catch {
      alert('Invalid backup file. Please choose a valid Nova CRM backup.');
    }
  };
  reader.readAsText(file);
  input.value = '';
}

function confirmClear() {
  if (confirm('This will permanently delete ALL customer data. Are you sure?')) {
    db = { customers: [] };
    save();
    localStorage.setItem('nova-crm-initialized', 'true');
    switchNav('dashboard');
  }
}

// ── Demo Data ──────────────────────────────────────────────────────────────

function initDemoData() {
  if (localStorage.getItem('nova-crm-initialized')) return;
  localStorage.setItem('nova-crm-initialized', 'true');
  if (db.customers.length > 0) return;
  db.customers = [
    {
      id: 'c1', name: 'Meera Patel', phone: '+91 98765 00001', wa: '+91 98765 00001',
      email: 'meera@textilesco.com', company: 'Patel Textiles', address: 'Ring Road',
      city: 'Surat', status: 'customer', followupDate: '2026-06-15',
      tags: ['VIP','Rhinestone','Wholesale'],
      notes: [{ id: 'n1', text: 'Placed large order for rhinestone borders, follow up on delivery.', ts: Date.now() - 86400000 * 3 }],
      activities: [{ id: 'a1', type: 'Call', date: '2026-06-10', note: 'Discussed Q2 order requirements.', ts: Date.now() - 86400000 * 4 }],
      createdAt: Date.now() - 86400000 * 30
    },
    {
      id: 'c2', name: 'Arjun Shah', phone: '+91 98765 00002', wa: '',
      email: 'arjun.shah@gmail.com', company: 'Shah Garments', address: 'Varachha Road',
      city: 'Surat', status: 'interested', followupDate: '2026-06-18',
      tags: ['Garments','New'],
      notes: [{ id: 'n2', text: 'Interested in laser cutting for garments. Send catalogue.', ts: Date.now() - 86400000 * 2 }],
      activities: [],
      createdAt: Date.now() - 86400000 * 10
    },
    {
      id: 'c3', name: 'Divya Krishnan', phone: '+91 99887 66554', wa: '+91 99887 66554',
      email: 'divya.k@outlook.com', company: 'DK Fashions', address: 'Adajan',
      city: 'Surat', status: 'negotiation', followupDate: '2026-06-20',
      tags: ['Fashion','Repeat'],
      notes: [{ id: 'n3', text: 'Negotiating price for 500 pcs laser cut panels.', ts: Date.now() - 86400000 }],
      activities: [{ id: 'a2', type: 'Meeting', date: '2026-06-12', note: 'Met at factory, showed samples.', ts: Date.now() - 86400000 * 2 }],
      createdAt: Date.now() - 86400000 * 20
    },
    {
      id: 'c4', name: 'Ravi Mehta', phone: '+91 90001 23456', wa: '+91 90001 23456',
      email: '', company: 'Mehta & Sons', address: 'Katargam',
      city: 'Surat', status: 'lead', followupDate: '2026-06-22',
      tags: ['Lead','CNC'],
      notes: [],
      activities: [],
      createdAt: Date.now() - 86400000 * 5
    },
    {
      id: 'c5', name: 'Sunita Agarwal', phone: '+91 88776 54321', wa: '',
      email: 'sunita@agarwal.in', company: '', address: 'Vesu',
      city: 'Surat', status: 'contacted', followupDate: '2026-06-25',
      tags: ['Individual'],
      notes: [{ id: 'n4', text: 'Called but no response. Try again next week.', ts: Date.now() - 86400000 * 6 }],
      activities: [],
      createdAt: Date.now() - 86400000 * 2
    }
  ];
  save();
}

// ── Boot ───────────────────────────────────────────────────────────────────

initDemoData();
renderDashboard();
