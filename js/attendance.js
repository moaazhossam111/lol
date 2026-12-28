// ============================================================================
// portfoaad TKD - Attendance Module (js/attendance.js)
// ============================================================================

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { supabase_config } from './config.js';

const supabase = createClient(supabase_config.url, supabase_config.anonKey);

(() => {
  const VALID_STATUSES = ['Present', 'Absent', 'Late'];

  function getTodayDate() {
    return new Date().toISOString().split('T')[0];
  }

  function normalizeStatus(status) {
    const formatted = String(status || '').trim();
    const match = VALID_STATUSES.find(s => s.toLowerCase() === formatted.toLowerCase());
    return match || 'Present';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function statusBadgeClass(status) {
    switch (normalizeStatus(status)) {
      case 'Present':
        return 'badge badge-present';
      case 'Late':
        return 'badge badge-late';
      default:
        return 'badge badge-absent';
    }
  }

  // جلب اللاعبين النشطين من جدول players في Supabase
  async function getActivePlayers() {
    const { data, error } = await supabase
      .from('players')
      .select('id, full_name, belt, status')
      .eq('status', 'Active')
      .order('full_name', { ascending: true });

    if (error) {
      console.error('Error loading active players:', error);
      throw error;
    }
    return data || [];
  }

  // جلب سجلات الحضور (حسب التاريخ أو اللاعب)
  async function fetchAttendance({ date = null, playerId = null } = {}) {
    let query = supabase.from('attendance').select('*');

    if (date) query = query.eq('record_date', date);
    if (playerId) query = query.eq('player_id', playerId);

    const { data, error } = await query.order('updated_at', { ascending: false });
    if (error) {
      console.error('Error fetching attendance:', error);
      throw error;
    }
    return data || [];
  }

  // تسجيل أو تحديث حضور لاعب في يوم معين (upsert لمنع التكرار)
  async function markAttendance({
    playerId,
    playerName = '',
    recordDate = getTodayDate(),
    status = 'Present',
    notes = ''
  }) {
    if (!playerId) throw new Error('Player ID is required.');
    const cleanStatus = normalizeStatus(status);

    const payload = {
      player_id: playerId,
      player_name: playerName,
      record_date: recordDate,
      status: cleanStatus,
      notes: String(notes || '').trim(),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('attendance')
      .upsert(payload, { onConflict: 'player_id,record_date' })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // حفظ حضور جماعي لعدة لاعبين في نفس التمرين
  async function bulkMarkAttendance(entries, recordDate = getTodayDate()) {
    if (!Array.isArray(entries) || entries.length === 0) return [];

    const payload = entries.map(entry => ({
      player_id: entry.playerId ?? entry.player_id,
      player_name: entry.playerName ?? entry.player_name ?? '',
      record_date: entry.recordDate ?? entry.record_date ?? recordDate,
      status: normalizeStatus(entry.status),
      notes: String(entry.notes || '').trim(),
      updated_at: new Date().toISOString()
    }));

    const { data, error } = await supabase
      .from('attendance')
      .upsert(payload, { onConflict: 'player_id,record_date' })
      .select();

    if (error) throw error;
    return data || [];
  }

  // حساب إحصائيات الحضور ونسبته
  function calculateStats(records = []) {
    const total = records.length;
    const present = records.filter(r => normalizeStatus(r.status) === 'Present').length;
    const late = records.filter(r => normalizeStatus(r.status) === 'Late').length;
    const absent = records.filter(r => normalizeStatus(r.status) === 'Absent').length;
    const attendanceRate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    return { total, present, late, absent, attendanceRate };
  }

  // رسم جدول الحضور اليومي
  async function renderAttendanceTable(date = getTodayDate()) {
    const tbody = document.getElementById('attendanceTableBody');
    const summaryEl = document.getElementById('attendanceSummary');
    if (!tbody) return;

    try {
      const [players, records] = await Promise.all([
        getActivePlayers(),
        fetchAttendance({ date })
      ]);

      const mapByPlayer = new Map(records.map(r => [String(r.player_id), r]));

      if (!players.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">لا يوجد لاعبون نشطون.</td></tr>';
      } else {
        tbody.innerHTML = players.map(player => {
          const existing = mapByPlayer.get(String(player.id));
          const currentStatus = normalizeStatus(existing?.status || 'Present');
          const notes = existing?.notes || '';

          return `
            <tr data-player-id="${escapeHtml(player.id)}" data-player-name="${escapeHtml(player.full_name)}">
              <td><strong>${escapeHtml(player.full_name)}</strong></td>
              <td><span class="badge badge-info">${escapeHtml(player.belt || 'White')}</span></td>
              <td>
                <select class="attendance-status-select" data-player-id="${escapeHtml(player.id)}">
                  <option value="Present" ${currentStatus === 'Present' ? 'selected' : ''}>Present</option>
                  <option value="Late" ${currentStatus === 'Late' ? 'selected' : ''}>Late</option>
                  <option value="Absent" ${currentStatus === 'Absent' ? 'selected' : ''}>Absent</option>
                </select>
              </td>
              <td>
                <input
                  type="text"
                  class="attendance-notes-input"
                  data-player-id="${escapeHtml(player.id)}"
                  value="${escapeHtml(notes)}"
                  placeholder="Optional note..."
                />
              </td>
              <td><span class="${statusBadgeClass(currentStatus)}">${currentStatus}</span></td>
            </tr>
          `;
        }).join('');
      }

      if (summaryEl) {
        const stats = calculateStats(records);
        summaryEl.textContent = `Date: ${date} | Present: ${stats.present} | Late: ${stats.late} | Absent: ${stats.absent} | Rate: ${stats.attendanceRate}%`;
      }
    } catch (err) {
      console.error('Render attendance error:', err);
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-danger);">تعذر تحميل الحضور من Supabase.</td></tr>';
    }
  }

  function bindAttendanceEvents() {
    const dateInput = document.getElementById('attendanceDate');
    const saveBtn = document.getElementById('saveAttendanceBtn');

    if (dateInput) {
      if (!dateInput.value) dateInput.value = getTodayDate();
      renderAttendanceTable(dateInput.value);
      dateInput.addEventListener('change', () => renderAttendanceTable(dateInput.value));
    } else {
      renderAttendanceTable(getTodayDate());
    }

    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const selectedDate = dateInput?.value || getTodayDate();
        const rows = document.querySelectorAll('#attendanceTableBody tr[data-player-id]');

        const entries = Array.from(rows).map(row => {
          const playerId = row.dataset.playerId;
          const playerName = row.dataset.playerName || `Player #${playerId}`;
          const status = row.querySelector('.attendance-status-select')?.value || 'Present';
          const notes = row.querySelector('.attendance-notes-input')?.value || '';
          return {
            playerId,
            playerName,
            recordDate: selectedDate,
            status,
            notes
          };
        });

        saveBtn.disabled = true;
        const originalText = saveBtn.textContent;
        saveBtn.textContent = 'Saving...';

        try {
          await bulkMarkAttendance(entries, selectedDate);
          await renderAttendanceTable(selectedDate);
          saveBtn.textContent = 'Saved ✓';
        } catch (err) {
          console.error(err);
          saveBtn.textContent = 'Error!';
        } finally {
          setTimeout(() => {
            saveBtn.textContent = originalText;
            saveBtn.disabled = false;
          }, 1200);
        }
      });
    }
  }

  window.AttendanceModule = {
    fetchAttendance,
    markAttendance,
    bulkMarkAttendance,
    calculateStats,
    renderAttendanceTable
  };

  document.addEventListener('DOMContentLoaded', bindAttendanceEvents);
})();