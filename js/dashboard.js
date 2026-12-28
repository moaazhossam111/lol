import { supabase } from './supabase.js';

const welcome = document.querySelector('#welcome');
const accountInfo = document.querySelector('#accountInfo');
const notice = document.querySelector('#notice');
const coachPanel = document.querySelector('#coachPanel');
const playersList = document.querySelector('#playersList');
const playerForm = document.querySelector('#playerForm');

function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

async function loadDashboard() {
  const { data: { user }, error: authError } =
    await supabase.auth.getUser();

  if (authError || !user) {
    window.location.href = './login.html';
    return;
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', user.id)
    .single();

  if (error || !profile) {
    notice.textContent = 'Could not load your profile.';
    return;
  }

  welcome.textContent = `Welcome, ${profile.full_name}`;
  accountInfo.textContent = profile.role.toUpperCase();

  const isCoach = profile.role === 'coach';

  coachPanel.hidden = !isCoach;

  document.querySelector('#listTitle').textContent =
    isCoach ? 'All Team Players' : 'My Player Profile';

  await loadPlayers(isCoach, user.id);
}

async function loadPlayers(isCoach, userId) {
  playersList.innerHTML =
    '<tr><td colspan="5">Loading...</td></tr>';

  let query = supabase
    .from('players')
    .select('id, profile_id, full_name, age, weight_kg, belt, status')
    .order('full_name');

  if (!isCoach) {
    query = query.eq('profile_id', userId);
  }

  const { data, error } = await query;

  if (error) {
    playersList.innerHTML =
      '<tr><td colspan="5">Unable to load records.</td></tr>';
    notice.textContent = error.message;
    return;
  }

  if (!data.length) {
    playersList.innerHTML =
      '<tr><td colspan="5">No linked player records found.</td></tr>';
    return;
  }

  playersList.innerHTML = data.map(player => `
    <tr>
      <td>${safe(player.full_name)}</td>
      <td>${safe(player.age ?? '—')}</td>
      <td>${safe(player.weight_kg ?? '—')} kg</td>
      <td>${safe(player.belt)}</td>
      <td>${safe(player.status)}</td>
    </tr>
  `).join('');
}

// Only coaches can create player records.
// Database RLS independently enforces this.
playerForm.addEventListener('submit', async event => {
  event.preventDefault();

  const button = playerForm.querySelector('button');
  button.disabled = true;
  notice.textContent = 'Saving player...';

  try {
    const { data: { user } } =
      await supabase.auth.getUser();

    if (!user) throw new Error('Sign in first.');

    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

    if (profileError) throw profileError;
    if (profile.role !== 'coach') {
      throw new Error('Coach permission required.');
    }

    const player = {
      full_name: document.querySelector('#playerName').value.trim(),
      age: Number(document.querySelector('#playerAge').value) || null,
      weight_kg: Number(document.querySelector('#playerWeight').value),
      belt: document.querySelector('#playerBelt').value,
      status: 'Active'
    };

    if (!player.full_name || !player.weight_kg) {
      throw new Error('Enter a name and valid weight.');
    }

    const { error } = await supabase
      .from('players')
      .insert(player);

    if (error) throw error;

    playerForm.reset();
    notice.textContent = 'Player added successfully.';

    await loadDashboard();

  } catch (error) {
    notice.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();

  if (error) {
    notice.textContent = error.message;
    return;
  }

  window.location.href = './login.html';
});

// Keep the dashboard synchronized with authentication state.
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT' || !session) {
    window.location.href = './login.html';
  }
});

await loadDashboard();
