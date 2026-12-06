// 企业开票弹窗：桌面 / 移动端菜单都可触发，Esc 与遮罩可关闭
    (function () {
      var modal = document.getElementById('invoice-modal');
      if (!modal) return;
      var openers = document.querySelectorAll('[data-invoice-open]');
      var closers = modal.querySelectorAll('[data-invoice-close]');

      function open() {
        modal.hidden = false;
        document.documentElement.style.overflow = 'hidden';
        requestAnimationFrame(function () { modal.classList.add('is-open'); });
        var drawer = document.getElementById('mobile-drawer');
        if (drawer) drawer.classList.remove('is-open');
      }
      function close() {
        modal.classList.remove('is-open');
        document.documentElement.style.overflow = '';
        setTimeout(function () { modal.hidden = true; }, 200);
      }

      openers.forEach(function (el) { el.addEventListener('click', function (e) { e.preventDefault(); open(); }); });
      closers.forEach(function (el) { el.addEventListener('click', close); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) close(); });
    })();
;
// 登录弹窗：直接对接 New API 的 /api/user/login（账号密码 / 2FA / 密码加密 / Turnstile）
    (function () {
      var modal = document.getElementById('login-modal');
      if (!modal) return;

      var $ = function (id) { return document.getElementById(id); };
      var state = { status: null, statusLoaded: false, flowToken: '', turnstileToken: '', widgetId: null, turnstileRequested: false, busy: false, lastFocus: null };

      function lang() { return (document.documentElement.lang || 'zh-CN').indexOf('en') === 0 ? 'en' : 'zh'; }
      function txt(zh, en) { return lang() === 'en' ? en : zh; }

      function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

      function setAlert(message, kind, trusted) {
        var box = $('login-alert');
        if (!box) return;
        if (!message) { box.hidden = true; box.innerHTML = ''; return; }
        box.setAttribute('data-kind', kind || 'error');
        box.innerHTML = '<span>' + (trusted ? message : esc(message)) + '</span>';
        box.hidden = false;
      }

      function setStep(step) {
        $('login-form').hidden = step !== 'login';
        $('login-2fa-form').hidden = step !== '2fa';
        $('login-title').textContent = step === '2fa' ? txt('两步验证', 'Two-factor verification') : txt('登录 LeeFun AI', 'Sign in to LeeFun AI');
        $('login-subtitle').textContent = step === '2fa' ? txt('该账号已开启动态口令保护', 'This account is protected by a one-time code') : txt('网关账号 · 令牌与配额控制台', 'Gateway account · tokens & quota console');
        setAlert('');
        if (step === '2fa') {
          var code = $('login-2fa-code');
          code.value = '';
          setTimeout(function () { code.focus(); }, 60);
        }
      }

      function setBusy(kind, busy) {
        state.busy = busy;
        var btn = kind === '2fa' ? $('login-2fa-submit') : $('login-submit');
        var spinner = kind === '2fa' ? $('login-2fa-spinner') : $('login-submit-spinner');
        var label = kind === '2fa' ? $('login-2fa-label') : $('login-submit-label');
        if (!btn) return;
        btn.disabled = busy;
        if (spinner) spinner.hidden = !busy;
        if (label) label.textContent = busy ? txt('正在验证…', 'Verifying…') : (kind === '2fa' ? txt('验证并登录', 'Verify & sign in') : txt('登录', 'Sign in'));
      }

      function open() {
        state.lastFocus = document.activeElement;
        modal.hidden = false;
        document.documentElement.style.overflow = 'hidden';
        requestAnimationFrame(function () { modal.classList.add('is-open'); });
        var drawer = $('mobile-drawer');
        if (drawer) drawer.classList.remove('is-open');
        setStep('login');
        setTimeout(function () { var el = $('login-username'); if (el) el.focus(); }, 120);
        bootstrap(true);
      }

      function close() {
        if (modal.hidden) return;
        modal.classList.remove('is-open');
        document.documentElement.style.overflow = '';
        setTimeout(function () { modal.hidden = true; }, 200);
        if (state.lastFocus && typeof state.lastFocus.focus === 'function') state.lastFocus.focus();
      }

      function redirectTarget() {
        var target = '/dashboard/overview';
        try {
          var q = new URLSearchParams(location.search).get('redirect');
          if (q && q.charAt(0) === '/') target = q;
        } catch (e) {}
        return target;
      }

      function finish() {
        var label = $('login-submit-label');
        if (label) label.textContent = txt('登录成功，正在进入…', 'Signed in, redirecting…');
        setTimeout(function () { location.href = redirectTarget(); }, 380);
      }

      function hasSessionHint() {
        return document.cookie.split('; ').some(function (c) { return c.indexOf('new_api_has_session=') === 0; });
      }

      function syncButton() {
        var loggedIn = hasSessionHint();
        document.querySelectorAll('[data-login-open]').forEach(function (el) {
          el.setAttribute('data-mode', loggedIn ? 'console' : 'login');
          if (loggedIn) {
            el.removeAttribute('data-i18n');
            el.textContent = txt('控制台', 'Console');
          } else {
            el.setAttribute('data-i18n', 'nav.login');
            el.textContent = txt('登录', 'Sign in');
          }
        });
      }

      async function status() {
        if (state.statusLoaded) return state.status;
        state.statusLoaded = true;
        try {
          var res = await fetch('/api/status', { cache: 'no-store', credentials: 'same-origin' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          var json = await res.json();
          state.status = (json && json.data) || null;
        } catch (e) { state.status = null; }
        return state.status;
      }

      function mountTurnstile() {
        var st = state.status;
        if (!st || !st.turnstile_check || !st.turnstile_site_key) return;
        if (!window.turnstile || state.widgetId !== null) return;
        var box = $('login-turnstile');
        if (!box) return;
        try {
          state.widgetId = window.turnstile.render(box, {
            sitekey: st.turnstile_site_key,
            theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
            language: lang() === 'en' ? 'en' : 'zh-cn',
            callback: function (token) { state.turnstileToken = token; },
            'expired-callback': function () { state.turnstileToken = ''; },
            'error-callback': function () { state.turnstileToken = ''; }
          });
        } catch (e) { setAlert(txt('人机验证组件初始化失败，请刷新页面后重试。', 'Human verification failed to initialize. Please refresh.')); }
      }

      function loadTurnstile() {
        if (window.turnstile) { mountTurnstile(); return; }
        if (state.turnstileRequested) return;
        state.turnstileRequested = true;
        window.__lfTurnstileReady = function () { mountTurnstile(); };
        var s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__lfTurnstileReady';
        s.async = true; s.defer = true;
        s.onerror = function () { setAlert(txt('人机验证脚本加载失败，请检查网络或广告拦截插件。', 'Verification script failed to load.')); };
        document.head.appendChild(s);
      }

      async function bootstrap(withTurnstile) {
        var st = await status();
        if (st && withTurnstile && st.turnstile_check) loadTurnstile();
        syncButton();
      }

      function pemToArrayBuffer(pem) {
        var body = pem.replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, '').replace(/\s+/g, '');
        var bin = atob(body);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes.buffer;
      }

      function bufferToBase64(buf) {
        var bytes = new Uint8Array(buf), str = '';
        for (var i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
        return btoa(str);
      }

      async function encryptPassword(password) {
        if (!window.crypto || !window.crypto.subtle) throw new Error(txt('当前页面非 HTTPS 环境，浏览器已禁用加密接口', 'Web Crypto is unavailable outside HTTPS'));
        var keyRes = await fetch('/api/user/login/encryption-key', { cache: 'no-store' });
        var keyJson = await keyRes.json();
        var key = keyJson && keyJson.data;
        if (!key || !key.kid || !key.public_key) throw new Error(txt('服务端加密公钥不可用', 'Server encryption key unavailable'));
        var cryptoKey = await window.crypto.subtle.importKey('spki', pemToArrayBuffer(key.public_key), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
        var payload = new TextEncoder().encode(password);
        var limit = (cryptoKey.algorithm.modulusLength / 8) - 66;
        if (payload.length > limit) throw new Error(txt('密码过长，请缩短后重试', 'Password too long'));
        var cipher = await window.crypto.subtle.encrypt({ name: 'RSA-OAEP' }, cryptoKey, payload);
        return { password_encrypted: bufferToBase64(cipher), encryption_key_id: key.key_id || key.kid };
      }

      async function submitLogin(event) {
        if (event) event.preventDefault();
        if (state.busy) return;
        var username = ($('login-username').value || '').trim();
        var password = $('login-password').value || '';
        if (!username) { setAlert(txt('请输入用户名。', 'Please enter your username.')); $('login-username').focus(); return; }
        if (!password) { setAlert(txt('请输入登录密码。', 'Please enter your password.')); $('login-password').focus(); return; }

        var st = await status();
        if (st && st.password_login_enabled === false) {
          setAlert(txt('管理员已关闭密码登录，请使用<a href="/login" style="text-decoration:underline">通行密钥 / 第三方登录</a>。', 'Password login is disabled. Please use <a href="/login" style="text-decoration:underline">passkey / third-party login</a>.'), 'error', true);
          return;
        }
        if (st && st.turnstile_check && !state.turnstileToken) { setAlert(txt('请先完成人机验证。', 'Please complete the human verification first.')); return; }

        var body = { username: username };
        if (st && st.password_login_encryption_enabled) {
          try { Object.assign(body, await encryptPassword(password)); }
          catch (e) { setAlert(txt('密码加密失败：', 'Password encryption failed: ') + (e && e.message ? e.message : 'unknown')); return; }
        } else {
          body.password = password;
        }

        var query = '';
        if (st && st.turnstile_check) query = '?turnstile=' + encodeURIComponent(state.turnstileToken || '');

        setBusy('login', true);
        try {
          var res = await fetch('/api/user/login' + query, {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          var json = await res.json().catch(function () { return {}; });
          var data = json && json.data;

          if (data && data.require_verification) {
            state.flowToken = data.flow_token || '';
            var methods = (data.methods || []).map(function (m) { return m && m.method; });
            if (methods.length && methods.indexOf('2fa') === -1) {
              setAlert(txt('该账号需使用<a href="/login" style="text-decoration:underline">通行密钥</a>完成验证，请前往标准登录页。', 'This account requires a passkey. Please use the standard login page.'), 'error', true);
              return;
            }
            setStep('2fa');
            return;
          }

          if (json && json.success) { finish(); return; }

          if (state.widgetId !== null && window.turnstile) {
            try { window.turnstile.reset(state.widgetId); } catch (e) {}
            state.turnstileToken = '';
          }
          setAlert((json && json.message) ? json.message : txt('登录失败，请检查用户名与密码。', 'Login failed. Check your username and password.'));
        } catch (e) {
          setAlert(txt('无法连接网关：', 'Cannot reach gateway: ') + (e && e.message ? e.message : 'network error'));
        } finally {
          setBusy('login', false);
        }
      }

      async function submitTwoFactor(event) {
        if (event) event.preventDefault();
        if (state.busy) return;
        var code = ($('login-2fa-code').value || '').replace(/\s/g, '');
        if (!/^\d{6}$/.test(code)) { setAlert(txt('请输入 6 位动态验证码。', 'Please enter the 6-digit code.')); return; }
        if (!state.flowToken) { setAlert(txt('验证会话已失效，请返回重新登录。', 'Verification session expired. Please sign in again.')); return; }

        setBusy('2fa', true);
        try {
          var res = await fetch('/api/user/login/2fa', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ flow_token: state.flowToken, code: code })
          });
          var json = await res.json().catch(function () { return {}; });
          if (json && json.success) { finish(); return; }
          setAlert((json && json.message) ? json.message : txt('验证码错误或已过期。', 'Invalid or expired code.'));
        } catch (e) {
          setAlert(txt('无法连接网关：', 'Cannot reach gateway: ') + (e && e.message ? e.message : 'network error'));
        } finally {
          setBusy('2fa', false);
        }
      }

      document.querySelectorAll('[data-login-open]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          e.preventDefault();
          if (el.getAttribute('data-mode') === 'console') { location.href = redirectTarget(); return; }
          open();
        });
      });
      document.querySelectorAll('[data-auth-cta]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          e.preventDefault();
          if (hasSessionHint()) { location.href = el.getAttribute('data-auth-in') || '/dashboard/overview'; return; }
          open();
        });
      });
      modal.querySelectorAll('[data-login-close]').forEach(function (el) { el.addEventListener('click', close); });
      $('login-form').addEventListener('submit', submitLogin);
      $('login-2fa-form').addEventListener('submit', submitTwoFactor);
      $('login-2fa-back').addEventListener('click', function () { state.flowToken = ''; setStep('login'); });

      $('login-eye').addEventListener('click', function () {
        var input = $('login-password');
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        document.querySelector('.login-eye-show').hidden = show;
        document.querySelector('.login-eye-hide').hidden = !show;
        $('login-eye').setAttribute('aria-label', show ? txt('隐藏密码', 'Hide password') : txt('显示密码', 'Show password'));
        input.focus();
      });

      $('login-2fa-code').addEventListener('input', function (e) {
        e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
        if (e.target.value.length === 6) submitTwoFactor();
      });

      document.addEventListener('keydown', function (e) {
        if (modal.hidden) return;
        if (e.key === 'Escape') { close(); return; }
        if (e.key === 'Tab') {
          var list = Array.prototype.filter.call(modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])'), function (el) { return el.offsetParent !== null; });
          if (!list.length) return;
          var first = list[0], last = list[list.length - 1];
          if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        }
      });

      // 语言切换后重新同步登录/控制台文案
      document.querySelectorAll('.lang-option').forEach(function (opt) {
        opt.addEventListener('click', function () { setTimeout(syncButton, 0); });
      });

      try { if (new URLSearchParams(location.search).get('login') === '1') open(); } catch (e) {}
      syncButton();
      bootstrap(false);
    })();