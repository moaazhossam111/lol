import { supabase } from './supabase.js';

const form = document.querySelector('#loginForm') || document.querySelector('#authForm');
const roleButtons = document.querySelectorAll('.role-btn');
const email = document.querySelector('#email');
const password = document.querySelector('#password');
const togglePassword = document.querySelector('#togglePassword');
const rememberMe = document.querySelector('#rememberMe');
const submitButton =
  form?.querySelector('button[type="submit"]') ||
  document.querySelector('#submitButton');
const message =
  document.querySelector('#errorMsg') ||
  document.querySelector('#message');

let selectedRole = 'coach';

function showMessage(text, error = false) {
  if (!message) return;
  message.textContent = text;
  message.style.color = error ? '#fca5a5' : '#35d995';
}

function setActiveRole(role) {
  selectedRole = role;
  roleButtons.forEach((btn) => {
    const isActive = btn.dataset.role === role;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

// تبديل الدور بين Coach و Player
roleButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const role = button.dataset.role || button.textContent.trim().toLowerCase();
    setActiveRole(role);
    showMessage('');
  });
});

// إظهار وإخفاء كلمة المرور
if (togglePassword && password) {
  togglePassword.addEventListener('click', () => {
    const isHidden = password.type === 'password';
    password.type = isHidden ? 'text' : 'password';
    togglePassword.textContent = isHidden ? 'Hide' : 'Show';
  });
}

// استرجاع الإيميل المحفوظ لو Remember me كان متعلم
const savedEmail = localStorage.getItem('portfoaad_tkd_email');
const savedRole = localStorage.getItem('portfoaad_tkd_role');
if (savedEmail && email) {
  email.value = savedEmail;
  if (rememberMe) rememberMe.checked = true;
}
if (savedRole) {
  setActiveRole(savedRole);
}

if (form) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (submitButton) submitButton.disabled = true;
    showMessage('Please wait...');

    try {
      const cleanEmail = email.value.trim().toLowerCase();
      if (!cleanEmail || !password.value) {
        throw new Error('Enter your email and password.');
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: password.value
      });

      if (error) throw error;

      // حفظ الدور المختار (والإيميل لو Remember me متعلم)
      localStorage.setItem('portfoaad_tkd_role', selectedRole);
      if (rememberMe?.checked) {
        localStorage.setItem('portfoaad_tkd_email', cleanEmail);
      } else {
        localStorage.removeItem('portfoaad_tkd_email');
      }

      // لو حابب تتحقق من دور المستخدم في metadata أو تكمل للداشبورد
      const userRole = data?.user?.user_metadata?.role;
      if (userRole && userRole !== selectedRole) {
        localStorage.setItem('portfoaad_tkd_role_mismatch', `${userRole}!=${selectedRole}`);
      }

      window.location.href = './index.html';
    } catch (error) {
      showMessage(error.message || 'Something went wrong.', true);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });
}

// تحويل المستخدم تلقائياً لو مسجل دخول بالفعل (معطّل مؤقتاً للاختبار)
async function checkExistingSession() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      window.location.href = './index.html';
    }
  } catch (error) {
    console.warn('Session check failed:', error);
  }
}

// checkExistingSession();