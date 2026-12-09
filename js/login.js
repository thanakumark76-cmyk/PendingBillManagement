(function () {
const { initStore, resetStore, authenticate, setSession } = window.PendingBillStore;

const form = document.getElementById('loginForm');
const errorBox = document.getElementById('loginError');

const togglePassword = document.getElementById('togglePassword');
togglePassword.addEventListener('click', () => {
  const password = document.getElementById('password');
  const showing = password.type === 'password';
  password.type = showing ? 'text' : 'password';
  togglePassword.textContent = showing ? 'Hide' : 'Show';
  togglePassword.setAttribute('aria-pressed', String(showing));
});

const resetButton = document.getElementById('resetApp');
function showError(message, allowReset = false) {
  errorBox.textContent = message;
  errorBox.style.display = 'block';
  resetButton.classList.toggle('visible', allowReset);
}

initStore().then(() => {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = document.getElementById('loginButton');
    button.disabled = true;
    button.textContent = 'Please wait...';
    errorBox.style.display = 'none';

    try {
      const account = await authenticate(
        document.getElementById('username').value,
        document.getElementById('password').value
      );
      setSession(account);
      window.location.replace(`./${account.role}.html`);
    } catch (error) {
      showError(error.message || 'Login failed. Check your username and password.');
    } finally {
      button.disabled = false;
      button.textContent = 'Sign in';
    }
  });
}).catch(error => {
  showError(error.message || 'Unable to start the app. Check Chrome storage permissions.', true);
});

resetButton.addEventListener('click', async () => {
  const confirmed = window.confirm('This permanently deletes all companies, accounts, invoices, and history saved in this browser. Continue?');
  if (!confirmed) return;
  try {
    resetStore();
    await initStore();
    showError('Local data reset. Sign in with username admin and password Admin@123.', false);
  } catch (error) {
    showError(error.message || 'Could not reset local app data.', true);
  }
});
})();
