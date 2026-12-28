// ============================================================================
// portfoaad TKD - Players Module (js/players.js)
// ============================================================================

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { supabase_config } from './config.js';

const supabase = createClient(supabase_config.url, supabase_config.anonKey);

(() => {
  const VALID_BELTS = ['White', 'Yellow', 'Green', 'Blue', 'Red', 'Black'];
  const VALID_STATUSES = ['Active', 'Inactive'];

  let editingPlayerId = null;

  function normalizeBelt(belt) {
    const match = VALID_BELTS.find(b => b.toLowerCase() === String(belt || '').trim().toLowerCase());
    return match || 'White';
  }

  function normalizeStatus(status) {
    const match = VALID_STATUSES.find(s => s.toLowerCase() === String(status || '').trim().toLowerCase());
    return match || 'Active';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function validatePlayerInput(data) {
    const fullName = String(data.full_name || '').trim();
    const weight = Number(data.weight_kg);
    const age = data.age === '' || data.age === null || data.age === undefined ? null : Number(data.age);

    if (fullName.length < 2) {
      throw new Error('Player full name must be at least 2 characters.');
    }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 200) {
      throw new Error('Weight must be a valid number between 1 and 200 kg.');
    }
    if (age !== null && (!Number.isFinite(age) || age < 5 || age > 80)) {
      throw new Error('Age must be between 5 and 80.');
    }

    return {
      full_name: fullName,
      age,
      weight_kg: Number(weight.toFixed(2)),
      belt: normalizeBelt(data.belt),
      phone: String(data.phone || '').trim(),
      status: normalizeStatus(data.status)
    };
  }

  async function fetchPlayers({ search = '', belt = '', status = '' } = {}) {
    let query = supabase.from('players').select('*');

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`);
    }
    if (belt) {
      query = query.eq('belt', belt);
    }
    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) {
      console.error('Error fetching players:', error);
      throw error;
    }
    return data || [];
  }

  async function createPlayer(input) {
    const payload = validatePlayerInput(input);

    const { data, error } = await supabase
      .from('players')
      .insert([payload])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async function updatePlayer(id, input) {
    const payload = validatePlayerInput(input);

    const { data, error } = await supabase
      .from('players')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async function deletePlayer(id) {
    const { error } = await supabase
      .from('players')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  }

  function calculatePlayerStats(players = []) {
    const total = players.length;
    const active = players.filter(p => normalizeStatus(p.status) === 'Active').length;
    const blackBelts = players.filter(p => normalizeBelt(p.belt) === 'Black').length;
    const avgWeight =
      total > 0
        ? (players.reduce((sum, p) => sum + (Number(p.weight_kg) || 0), 0) / total).toFixed(1)
        : '0.0';

    return { total, active, inactive: total - active, blackBelts, avgWeight };
  }

  async function renderPlayersTable() {
    const tbody = document.getElementById('playersTableBody');
    if (!tbody) return;

    const search = document.getElementById('playerSearchInput')?.value.trim() || '';
    const belt = document.getElementById('playerBeltFilter')?.value || '';
    const status = document.getElementById('playerStatusFilter')?.value || '';

    try {
      const players = await fetchPlayers({ search, belt, status });
      const statsEl = document.getElementById('playersSummary');

      if (statsEl) {
        const stats = calculatePlayerStats(players);
        statsEl.textContent = `Total: ${stats.total} | Active: ${stats.active} | Black Belts: ${stats.blackBelts} | Avg Weight: ${stats.avgWeight} kg`;
      }

      if (!players.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">No players found.</td></tr>';
        return;
      }

      tbody.innerHTML = players.map(player => {
        const statusClass = normalizeStatus(player.status) === 'Active' ? 'badge badge-success' : 'badge badge-danger';
        return `
          <tr data-player-id="${player.id}">
            <td><strong>${escapeHtml(player.full_name)}</strong></td>
            <td>${player.age ?? '-'}</td>
            <td>${Number(player.weight_kg || 0).toFixed(1)} kg</td>
            <td><span class="badge badge-info">${escapeHtml(player.belt)}</span></td>
            <td>${escapeHtml(player.phone || '-')}</td>
            <td><span class="${statusClass}">${escapeHtml(player.status)}</span></td>
            <td>
              <button type="button" class="btn btn-secondary btn-sm player-edit-btn" data-id="${player.id}">Edit</button>
              <button type="button" class="btn btn-primary btn-sm player-delete-btn" data-id="${player.id}">Delete</button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('Render error:', err);
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-danger);">Failed to load players.</td></tr>';
    }
  }

  function resetPlayerForm() {
    editingPlayerId = null;
    const form = document.getElementById('playerForm');
    if (form) form.reset();
    const submitBtn = document.getElementById('playerSubmitBtn');
    if (submitBtn) submitBtn.textContent = 'Add Player';
  }

  async function populateFormForEdit(id) {
    try {
      const players = await fetchPlayers();
      const player = players.find(p => String(p.id) === String(id));
      if (!player) return;

      editingPlayerId = player.id;
      const setVal = (selectorId, val) => {
        const el = document.getElementById(selectorId);
        if (el) el.value = val ?? '';
      };

      setVal('playerFullName', player.full_name);
      setVal('playerAge', player.age);
      setVal('playerWeight', player.weight_kg);
      setVal('playerBelt', player.belt);
      setVal('playerPhone', player.phone);
      setVal('playerStatus', player.status);

      const submitBtn = document.getElementById('playerSubmitBtn');
      if (submitBtn) submitBtn.textContent = 'Update Player';
    } catch (err) {
      console.error('Error populating edit form:', err);
    }
  }

  function bindPlayerEvents() {
    const form = document.getElementById('playerForm');
    const cancelBtn = document.getElementById('playerCancelBtn');
    const tbody = document.getElementById('playersTableBody');

    ['playerSearchInput', 'playerBeltFilter', 'playerStatusFilter'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        const evt = el.tagName === 'INPUT' ? 'input' : 'change';
        el.addEventListener(evt, () => renderPlayersTable());
      }
    });

    if (form) {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const feedback = document.getElementById('playerFormMessage');
        const input = {
          full_name: document.getElementById('playerFullName')?.value,
          age: document.getElementById('playerAge')?.value,
          weight_kg: document.getElementById('playerWeight')?.value,
          belt: document.getElementById('playerBelt')?.value,
          phone: document.getElementById('playerPhone')?.value,
          status: document.getElementById('playerStatus')?.value
        };

        try {
          if (editingPlayerId !== null) {
            await updatePlayer(editingPlayerId, input);
          } else {
            await createPlayer(input);
          }
          resetPlayerForm();
          await renderPlayersTable();
          if (feedback) {
            feedback.className = 'badge badge-success';
            feedback.textContent = 'Saved successfully.';
          }
        } catch (err) {
          if (feedback) {
            feedback.className = 'badge badge-danger';
            feedback.textContent = err.message || 'Failed to save player.';
          }
        }
      });
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', resetPlayerForm);
    }

    if (tbody) {
      tbody.addEventListener('click', async e => {
        const editBtn = e.target.closest('.player-edit-btn');
        if (editBtn) {
          await populateFormForEdit(editBtn.dataset.id);
          return;
        }

        const deleteBtn = e.target.closest('.player-delete-btn');
        if (deleteBtn) {
          const confirmed = window.confirm('Are you sure you want to delete this player?');
          if (!confirmed) return;
          await deletePlayer(deleteBtn.dataset.id);
          await renderPlayersTable();
        }
      });
    }

    renderPlayersTable();
  }

  window.PlayerModule = {
    fetchPlayers,
    createPlayer,
    updatePlayer,
    deletePlayer,
    calculatePlayerStats,
    renderPlayersTable
  };

  document.addEventListener('DOMContentLoaded', bindPlayerEvents);
})();