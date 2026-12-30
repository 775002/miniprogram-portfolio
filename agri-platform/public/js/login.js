const form = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const submitButton = document.getElementById('submit');
const errorText = document.getElementById('error');

const params = new URLSearchParams(window.location.search);
const rawNext = params.get('next') || '/';
const nextUrl = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';

function showError(message) {
  errorText.textContent = message || '';
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showError('');
  submitButton.disabled = true;
  submitButton.textContent = '正在验证…';
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        username: usernameInput.value.trim(),
        password: passwordInput.value
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      showError(data.error || '登录失败，请稍后再试');
      passwordInput.select();
      return;
    }
    window.location.replace(nextUrl);
  } catch (error) {
    showError('网络异常，请检查连接后重试');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = '进入监测中枢';
  }
});

fetch('/api/auth/me', { credentials: 'same-origin' })
  .then((response) => response.json())
  .then((data) => {
    if (data.authenticated) window.location.replace(nextUrl);
  })
  .catch(() => {});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

document.querySelectorAll('.demo-btns button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const u = document.getElementById('username');
    const p = document.getElementById('password');
    if (u) u.value = btn.dataset.user || '';
    if (p) p.value = btn.dataset.pass || '';
    showError('');
    if (p) p.focus();
  });
});
