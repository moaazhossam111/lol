import { supabase } from './supabase.js';

const ROLE_KEY = 'portfoaad_tkd_role';

let beltsData = [];
let champsData = [];

const userInfo = document.getElementById('userInfo');
const logoutBtn = document.getElementById('logoutBtn');
const coachForms = document.getElementById('coachForms');
const playerSelect = document.getElementById('playerSelect');
const playerSearch = document.getElementById('playerSearch');
const beltForm = document.getElementById('beltForm');
const championshipForm = document.getElementById('championshipForm');
const statusEl = document.getElementById('recordsStatus');
const beltsTbody = document.getElementById('beltsTbody');
const champsTbody = document.getElementById('champsTbody');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setStatus(msg, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = msg;
  statusEl.style.color = isError ? '#c62828' : '#2e7d32';
}

function setDefaultDates() {
  const today = new Date().toISOString().split('T')[0];
  const promotedAt = document.getElementById('promotedAt');
  const eventDate = document.getElementById('eventDate');
  if (promotedAt && !promotedAt.value) promotedAt.value = today;
  if (eventDate && !eventDate.value) eventDate.value = today;
}

async function initAuthAndRole() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) {
    window.location.href = 'login.html';
    return null;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', session.user.id)
    .maybeSingle();

  const role = profile?.role || localStorage.getItem(ROLE_KEY) || 'player';
  const name = profile?.full_name || session.user.email;

  if (userInfo) {
    userInfo.textContent = `${name} — (${role === 'coach' ? 'مدرب' : 'لاعب'})`;
  }

  if (role !== 'coach' && coachForms) {
    coachForms.style.display = 'none';
  }

  return { user: session.user, role };
}

async function loadPlayers(role) {
  if (!playerSelect) return;

  if (role !== 'coach') {
    playerSelect.innerHTML = '<option value="">سجلك الشخصي</option>';
    playerSelect.disabled = true;
    return;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .eq('role', 'player')
    .order('full_name', { ascending: true });

  if (error) {
    setStatus('حصل خطأ في تحميل اللاعبين: ' + error.message, true);
    return;
  }

  playerSelect.innerHTML =
    '<option value="">-- اختر اللاعب --</option>' +
    (data || []).map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.full_name)}</option>`).join('');
}

function getPlayerName(row, profilesMap) {
  if (row.profiles?.full_name) return row.profiles.full_name;
  if (row.player_id && profilesMap.has(row.player_id)) return profilesMap.get(row.player_id);
  return '-';
}

function renderTables(profilesMap = new Map()) {
  const query = (playerSearch?.value || '').trim().toLowerCase();

  const filteredBelts = beltsData.filter((row) =>
    getPlayerName(row, profilesMap).toLowerCase().includes(query)
  );

  const filteredChamps = champsData.filter((row) =>
    getPlayerName(row, profilesMap).toLowerCase().includes(query)
  );

  if (beltsTbody) {
    beltsTbody.innerHTML = filteredBelts.length
      ? filteredBelts
          .map(
            (row) => `
          <tr>
            <td>${escapeHtml(getPlayerName(row, profilesMap))}</td>
            <td>${escapeHtml(row.old_belt)}</td>
            <td>${escapeHtml(row.new_belt)}</td>
            <td>${escapeHtml(row.promoted_at)}</td>
            <td>${escapeHtml(row.notes || '-')}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="5">لا توجد ترقيات مسجلة.</td></tr>';
  }

  if (champsTbody) {
    champsTbody.innerHTML = filteredChamps.length
      ? filteredChamps
          .map(
            (row) => `
          <tr>
            <td>${escapeHtml(getPlayerName(row, profilesMap))}</td>
            <td>${escapeHtml(row.tournament_name)}</td>
            <td>${escapeHtml(row.level || '-')}</td>
            <td>${escapeHtml(row.medal || '-')}</td>
            <td>${escapeHtml(row.event_date)}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="5">لا توجد بطولات مسجلة.</td></tr>';
  }
}

let latestProfilesMap = new Map();

async function loadRecords() {
  const [beltsRes, champsRes, profilesRes] = await Promise.all([
    supabase
      .from('belt_promotions')
      .select('id, player_id, old_belt, new_belt, promoted_at, notes')
      .order('promoted_at', { ascending: false }),
    supabase
      .from('championships')
      .select('id, player_id, tournament_name, level, medal, event_date')
      .order('event_date', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, full_name'),
  ]);

  if (!profilesRes.error && profilesRes.data) {
    latestProfilesMap = new Map(profilesRes.data.map((p) => [p.id, p.full_name]));
  }

  if (beltsRes.error) {
    setStatus('خطأ في تحميل الترقيات: ' + beltsRes.error.message, true);
  } else {
    beltsData = beltsRes.data || [];
  }

  if (champsRes.error) {
    setStatus('خطأ في تحميل البطولات: ' + champsRes.error.message, true);
  } else {
    champsData = champsRes.data || [];
  }

  renderTables(latestProfilesMap);
}

beltForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const playerId = playerSelect?.value;
  if (!playerId) {
    setStatus('اختار اللاعب الأول.', true);
    return;
  }

  const oldBelt = document.getElementById('oldBelt').value.trim();
  const newBelt = document.getElementById('newBelt').value.trim();
  const promotedAt = document.getElementById('promotedAt').value;
  const notes = document.getElementById('beltNotes').value.trim() || null;

  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase.from('belt_promotions').insert({
    player_id: playerId,
    old_belt: oldBelt,
    new_belt: newBelt,
    promoted_at: promotedAt,
    notes,
    created_by: user?.id || null,
  });

  if (error) {
    setStatus('فشل حفظ الترقية: ' + error.message, true);
    return;
  }

  // لو عندك جدول players مربوط بـ user_id، حدث الحزام هناك بأمان
  await supabase.from('players').update({ belt: newBelt }).eq('user_id', playerId);

  beltForm.reset();
  setDefaultDates();
  setStatus('تم حفظ ترقية الحزام بنجاح.');
  await loadRecords();
});

championshipForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const playerId = playerSelect?.value;
  if (!playerId) {
    setStatus('اختار اللاعب الأول.', true);
    return;
  }

  const tournamentName = document.getElementById('tournamentName').value.trim();
  const level = document.getElementById('level').value.trim() || null;
  const medal = document.getElementById('medal').value.trim() || null;
  const eventDate = document.getElementById('eventDate').value;
  const notes = document.getElementById('champNotes').value.trim() || null;

  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase.from('championships').insert({
    player_id: playerId,
    tournament_name: tournamentName,
    level,
    medal,
    event_date: eventDate,
    notes,
    created_by: user?.id || null,
  });

  if (error) {
    setStatus('فشل حفظ البطولة: ' + error.message, true);
    return;
  }

  championshipForm.reset();
  setDefaultDates();
  setStatus('تم حفظ البطولة بنجاح.');
  await loadRecords();
});

logoutBtn?.addEventListener('click', async () => {
  await supabase.auth.signOut();
  window.location.href = 'login.html';
});

playerSearch?.addEventListener('input', () => renderTables(latestProfilesMap));

document.addEventListener('DOMContentLoaded', async () => {
  setDefaultDates();
  const auth = await initAuthAndRole();
  if (!auth) return;
  await loadPlayers(auth.role);
  await loadRecords();
});