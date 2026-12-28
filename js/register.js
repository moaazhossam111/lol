import { supabase } from './supabase.js';

const ROLE_KEY = 'portfoaad_tkd_role';

document.addEventListener('DOMContentLoaded', () => {
  const roleBtns = document.querySelectorAll('.role-btn');
  const form = document.getElementById('registerForm');
  const toggleBtn = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('password');
  const statusMsg = document.getElementById('statusMsg');
  const guardianGroup = document.getElementById('guardianPhonesGroup');
  const guardianContainer = document.getElementById('guardianPhonesContainer');

  let selectedRole = localStorage.getItem(ROLE_KEY) || 'coach';

  const syncGuardianInputs = () => {
    if (!guardianGroup || !guardianContainer) return;
    const isPlayer = selectedRole === 'player';
    guardianGroup.style.display = isPlayer ? 'block' : 'none';
    const inputs = guardianContainer.querySelectorAll('.guardian-phone-input');
    inputs.forEach((input, index) => {
      input.required = isPlayer && index === 0;
    });
  };

  const syncRoleUI = (role) => {
    selectedRole = role === 'player' ? 'player' : 'coach';
    localStorage.setItem(ROLE_KEY, selectedRole);
    roleBtns.forEach((btn) => {
      const isMatch = btn.dataset.role === selectedRole;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
    syncGuardianInputs();
  };

  syncRoleUI(selectedRole);

  roleBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      syncRoleUI(btn.dataset.role || btn.textContent.trim().toLowerCase());
    });
  });

  toggleBtn?.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    toggleBtn.textContent = isPassword ? 'Hide' : 'Show';
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fullName = document.getElementById('fullName').value.trim();
    const phone = document.getElementById('phone')?.value.trim() || '';
    const email = document.getElementById('email').value.trim();
    const password = passwordInput.value;
    const submitBtn = form.querySelector('.btn-submit');

    const guardianPhones =
      selectedRole === 'player'
        ? Array.from(document.querySelectorAll('.guardian-phone-input'))
            .map((input) => input.value.trim())
            .filter(Boolean)
        : [];

    if (!phone) {
      statusMsg.className = 'status-msg error';
      statusMsg.textContent = 'Please enter your phone number.';
      return;
    }

    if (selectedRole === 'player' && guardianPhones.length === 0) {
      statusMsg.className = 'status-msg error';
      statusMsg.textContent = 'Please enter at least one guardian phone number.';
      return;
    }

    statusMsg.className = 'status-msg';
    statusMsg.textContent = 'Please wait...';
    submitBtn.disabled = true;

    try {
      const metadata = {
        full_name: fullName,
        phone,
        role: selectedRole,
      };

      if (selectedRole === 'player') {
        metadata.guardian_phones = guardianPhones;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
        },
      });

      if (error) {
        statusMsg.className = 'status-msg error';
        statusMsg.textContent = error.message;
        return;
      }

      if (data?.session) {
        statusMsg.className = 'status-msg success';
        statusMsg.textContent = 'Account created! Redirecting...';
        window.location.href = 'login.html';
      } else {
        statusMsg.className = 'status-msg success';
        statusMsg.textContent = 'Account created! You can now sign in.';
      }
    } catch (err) {
      statusMsg.className = 'status-msg error';
      statusMsg.textContent = err?.message || 'Something went wrong.';
    } finally {
      submitBtn.disabled = false;
    }
  });
});