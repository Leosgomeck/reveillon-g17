/* Abertura (vídeo) e senha. As fichas vêm cifradas em base.json e só abrem com a senha certa. */
(function () {
  var V = '31';
  var $ab = document.getElementById('abertura');
  var $video = document.getElementById('video');
  var $porta = document.getElementById('porta');
  var $senha = document.getElementById('senha');
  var $erro = document.getElementById('portaErro');
  var $entrar = document.getElementById('btnEntrar');
  var $ver = document.getElementById('btnVer');
  var CHAVE = 'g17-senha';
  var base = null, chave = null, midias = {};

  function guardada() { try { return sessionStorage.getItem(CHAVE); } catch (e) { return null; } }
  function guardar(s) { try { sessionStorage.setItem(CHAVE, s); } catch (e) {} }
  function esquecer() { try { sessionStorage.removeItem(CHAVE); } catch (e) {} }

  function bytes(b64) {
    var s = atob(b64), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }

  function carregarBase() {
    if (!base) {
      base = fetch('base.json?v=' + V).then(function (r) {
        if (!r.ok) throw new Error('rede');
        return r.json();
      });
      base.catch(function () { base = null; }); // permite tentar de novo
    }
    return base;
  }

  // Devolve as fichas ou null, se a senha estiver errada.
  function abrir(senha) {
    return carregarBase().then(function (b) {
      return crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
        .then(function (k) {
          return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(b.sal), iterations: b.voltas },
            k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        })
        .then(function (k) {
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(b.iv) }, k, bytes(b.dados))
            .then(function (d) { chave = k; return d; }, function () { return null; });
        })
        .then(function (d) { return d && JSON.parse(new TextDecoder().decode(d)); });
    });
  }

  // Vídeos das fichas: também cifrados (12 bytes de iv + dados). Devolve o endereço local do vídeo.
  window.G17_MIDIA = function (nome) {
    if (!midias[nome]) {
      midias[nome] = fetch(nome + '.bin?v=' + V).then(function (r) {
        if (!r.ok) throw new Error('rede');
        return r.arrayBuffer();
      }).then(function (a) {
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(a, 0, 12) }, chave, new Uint8Array(a, 12));
      }).then(function (d) { return URL.createObjectURL(new Blob([d], { type: 'video/mp4' })); });
      midias[nome].catch(function () { delete midias[nome]; });
    }
    return midias[nome];
  };

  function script(src) {
    return new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = src + '?v=' + V; s.onload = ok; s.onerror = falha;
      document.body.appendChild(s);
    });
  }

  function entrar(d) {
    window.G17_TEMAS = d.TEMAS; window.G17_FICHAS = d.FICHAS; window.G17_MESAS = d.MESAS; window.G17_FONTES = d.FONTES; window.G17_CAPAS = d.CAPAS;
    return script('engine.js').then(function () { return script('app.js'); }).then(function () {
      $ab.remove(); $porta.remove();
      document.body.classList.remove('fechado');
    });
  }

  // ---------- abertura ----------
  var saiu = false, url = null;
  var $som = document.getElementById('btnSom');
  $som.addEventListener('click', function () {
    $som.hidden = true;
    $video.muted = false;
    $video.currentTime = 0;
    $video.play().catch(pedirSenha);
  });
  function pedirSenha() {
    if (saiu) return;
    saiu = true;
    $video.pause();
    $ab.hidden = true;
    $porta.hidden = false;
    if (url) URL.revokeObjectURL(url);
    $senha.focus();
  }
  function tocarAbertura() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { pedirSenha(); return; }
    // internet lenta ou vídeo com defeito nunca trancam a equipe na abertura
    var limite = setTimeout(pedirSenha, 8000);
    $video.addEventListener('playing', function () { clearTimeout(limite); });
    $video.addEventListener('ended', pedirSenha);
    $video.addEventListener('error', pedirSenha);
    document.getElementById('btnPular').addEventListener('click', pedirSenha);
    fetch('abertura.mp4?v=' + V).then(function (r) {
      if (!r.ok) throw new Error('video');
      return r.blob();
    }).then(function (b) {
      if (saiu) return;
      url = URL.createObjectURL(b);
      $video.src = url;
      return $video.play().catch(function (e) {
        // o navegador só libera som depois de um toque: toca mudo e oferece o som
        if (saiu || e.name !== 'NotAllowedError') throw e;
        $video.muted = true;
        $som.hidden = false;
        return $video.play();
      });
    }).catch(pedirSenha);
  }

  // ---------- senha ----------
  $ver.addEventListener('click', function () {
    var mostrar = $senha.type === 'password';
    $senha.type = mostrar ? 'text' : 'password';
    $ver.textContent = mostrar ? 'Ocultar' : 'Mostrar';
    $ver.setAttribute('aria-pressed', mostrar ? 'true' : 'false');
    $senha.focus();
  });

  $porta.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var s = $senha.value.trim();
    if (!s || $entrar.disabled) return;
    $erro.textContent = '';
    $entrar.disabled = true; $entrar.textContent = 'Abrindo…';
    abrir(s).then(function (d) {
      if (!d) { $erro.textContent = 'Senha incorreta. Confira e tente de novo.'; $senha.select(); return; }
      guardar(s);
      return entrar(d);
    }).catch(function () {
      $erro.textContent = 'Não foi possível abrir. Confira a internet e tente de novo.';
    }).then(function () { $entrar.disabled = false; $entrar.textContent = 'Entrar'; });
  });

  // Recarregou a mesma aba: não repete a abertura nem a senha.
  var s = guardada();
  if (s) {
    abrir(s).then(function (d) {
      if (d) return entrar(d);
      esquecer(); tocarAbertura(); // a senha mudou
    }).catch(function () { tocarAbertura(); });
  } else {
    carregarBase().catch(function () {});
    tocarAbertura();
  }

  // ---------- offline ----------
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
