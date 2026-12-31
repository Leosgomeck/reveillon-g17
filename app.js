/* Interface: pergunta por texto ou voz, resposta em ficha padrão, áudio por ficha e navegação por tema. */
(function () {
  var eng = new G17Engine(G17_FICHAS, G17_MESAS);
  var $conv = document.getElementById('conversa');
  var $inicio = document.getElementById('inicio');
  var $form = document.getElementById('form');
  var $inp = document.getElementById('pergunta');
  var $mic = document.getElementById('btnMic');
  var $voz = document.getElementById('btnVoz');
  var $temas = document.getElementById('temas');

  // ---------- util ----------
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function botao(cls, txt, onClick) {
    var b = el('button', cls, txt);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function rolarPara(no) {
    requestAnimationFrame(function () { no.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }
  function lerPref(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } }
  function salvarPref(k, v) { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) {} }

  // ---------- menu principal ----------
  var $menu = document.getElementById('btnMenu');
  var noMenu = true;
  function tirarInicio() {
    if (!noMenu) return;
    noMenu = false;
    $inicio.hidden = true;
    $menu.hidden = false;
    // o botão "voltar" do celular também leva ao menu, em vez de fechar o app
    history.pushState({ g17: 'resposta' }, '');
  }
  function mostrarMenu() {
    if (noMenu) return;
    noMenu = true;
    pararAudio();
    pararVideos();
    if (ouvindo) { try { rec.abort(); } catch (e) {} }
    while ($inicio.nextSibling) $conv.removeChild($inicio.nextSibling);
    $inicio.hidden = false;
    $menu.hidden = true;
    $inp.value = '';
    window.scrollTo(0, 0);
  }
  function voltarMenu() {
    if (noMenu) return;
    mostrarMenu();
    history.back();
  }
  window.addEventListener('popstate', mostrarMenu);
  $menu.addEventListener('click', voltarMenu);
  function botaoMenu() { return botao('voltar', '← Menu principal', voltarMenu); }

  // ---------- áudio (leitura em voz alta) ----------
  var tts = 'speechSynthesis' in window;
  var tocando = null; // botão "Ouvir" ativo
  var vozBR = null;
  function escolherVoz() {
    if (!tts) return;
    var vs = speechSynthesis.getVoices().filter(function (v) { return /pt(-|_)BR/i.test(v.lang); });
    vozBR = vs.find(function (v) { return /google|luciana|francisca|natural/i.test(v.name); }) || vs[0] || null;
  }
  if (tts) { escolherVoz(); speechSynthesis.onvoiceschanged = escolherVoz; }

  function textoFala(f) {
    var partes = [f.resposta];
    (f.tabelas || []).forEach(function (t) {
      partes.push(t.t);
      t.linhas.forEach(function (l) { partes.push(l[0] + ': ' + l[l.length - 1]); });
    });
    partes = partes.concat(f.passos || []);
    if (f.script && f.script.length) partes.push('O que falar: ' + f.script.join(' '));
    return partes.join('. ')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/R\$ ?(\d+(?:[.,]\d+)*)/g, '$1 reais').replace(/–/g, ' a ').replace(/·/g, ',').replace(/"/g, '')
      .replace(/\.\s*\./g, '.');
  }

  function pararAudio() {
    if (!tts) return;
    speechSynthesis.cancel();
    if (tocando) { tocando.classList.remove('ativo'); tocando.textContent = '▶ Ouvir'; tocando = null; }
  }

  function falar(f, btn) {
    if (!tts) return;
    pararAudio();
    pararVideos();
    // frases curtas: evita corte de áudio longo em alguns navegadores
    var frases = (textoFala(f).match(/[^.!?]+[.!?]*/g) || []).map(function (x) { return x.trim(); }).filter(Boolean);
    if (btn) { tocando = btn; btn.classList.add('ativo'); btn.textContent = '■ Parar'; }
    frases.forEach(function (fr, i) {
      var u = new SpeechSynthesisUtterance(fr);
      u.lang = 'pt-BR'; u.rate = 1.05;
      if (vozBR) u.voice = vozBR;
      if (i === frases.length - 1) u.onend = function () { if (tocando === btn) pararAudio(); };
      speechSynthesis.speak(u);
    });
  }

  var lerAlto = tts && lerPref('g17-voz', false);
  function atualizarVoz() { $voz.setAttribute('aria-pressed', lerAlto ? 'true' : 'false'); }
  if (!tts) $voz.style.display = 'none';
  atualizarVoz();
  $voz.addEventListener('click', function () {
    lerAlto = !lerAlto; salvarPref('g17-voz', lerAlto); atualizarVoz();
    if (!lerAlto) pararAudio();
  });

  // ---------- ficha ----------
  function bloco(titulo, cls) {
    var s = el('section', 'bloco ' + (cls || ''));
    if (titulo) s.appendChild(el('h3', null, titulo));
    return s;
  }

  // ---------- vídeo dentro da ficha ----------
  function pararVideos(menos) {
    Array.prototype.forEach.call($conv.querySelectorAll('video'), function (v) { if (v !== menos) v.pause(); });
  }
  function blocoVideo(x) {
    var b = bloco('Vídeo', 'video');
    b.appendChild(el('p', 'video-nome', x.t));
    var v = el('video');
    v.controls = true; v.playsInline = true; v.setAttribute('playsinline', '');
    v.setAttribute('aria-label', x.t);
    if (window.G17_CAPAS && G17_CAPAS[x.arquivo]) v.poster = G17_CAPAS[x.arquivo];
    v.addEventListener('play', function () { pararAudio(); pararVideos(v); });
    var info = el('p', 'video-info');
    info.setAttribute('role', 'status');
    b.appendChild(v); b.appendChild(info);
    function carregar() {
      info.textContent = 'Carregando o vídeo…';
      G17_MIDIA(x.arquivo).then(function (url) {
        v.src = url; info.textContent = '';
      }).catch(function () {
        info.textContent = 'O vídeo não carregou. Confira a internet. ';
        info.appendChild(botao('chip', 'Tentar de novo', carregar));
      });
    }
    carregar();
    return b;
  }

  // ---------- tabela (o conteúdo vem das fichas cifradas) ----------
  function tabela(t) {
    var tb = el('table', 'tabela');
    tb.appendChild(el('caption', null, t.t));
    var th = el('thead'), tr = el('tr');
    t.cab.forEach(function (c) { var h = el('th', null, c); h.scope = 'col'; tr.appendChild(h); });
    th.appendChild(tr); tb.appendChild(th);
    var corpo = el('tbody');
    t.linhas.forEach(function (l) {
      var r = el('tr');
      l.forEach(function (v, i) { var c = el(i ? 'td' : 'th', null, v); if (!i) c.scope = 'row'; r.appendChild(c); });
      corpo.appendChild(r);
    });
    tb.appendChild(corpo);
    return tb;
  }

  function cartao(f, vazio) {
    var c = el('article', 'resp' + (vazio ? ' vazio' : ''));
    var topo = el('div', 'resp-topo');
    topo.appendChild(el('span', 'area', f.tema));
    var btnOuvir = null;
    if (tts && !vazio) {
      btnOuvir = botao('ouvir', '▶ Ouvir', function () {
        if (tocando === btnOuvir) pararAudio(); else falar(f, btnOuvir);
      });
      btnOuvir.setAttribute('aria-label', 'Ouvir a resposta');
      topo.appendChild(btnOuvir);
    }
    c.appendChild(topo);
    c.appendChild(el('h2', null, f.topico));
    c.appendChild(el('p', 'resposta', f.resposta));

    (f.tabelas || []).forEach(function (t) { c.appendChild(tabela(t)); });
    (f.videos || []).forEach(function (x) { c.appendChild(blocoVideo(x)); });
    if (f.passos && f.passos.length) {
      var b = bloco('Como fazer');
      var ul = el('ul');
      f.passos.forEach(function (t) { ul.appendChild(el('li', null, t)); });
      b.appendChild(ul); c.appendChild(b);
    }
    if (f.script && f.script.length) {
      var bs = bloco('O que falar', 'script');
      f.script.forEach(function (t) { bs.appendChild(el('blockquote', null, t)); });
      c.appendChild(bs);
    }
    if (f.interno && f.interno.length) {
      var bi = bloco('Interno · não falar ao cliente', 'interno');
      f.interno.forEach(function (t) { bi.appendChild(el('p', null, t)); });
      c.appendChild(bi);
    }
    if (f.links && f.links.length) {
      var bl = bloco('Links', 'links');
      f.links.forEach(function (l) {
        var a = el('a', 'link', l.t + ' ↗');
        a.href = l.u; a.target = '_blank'; a.rel = 'noopener';
        bl.appendChild(a);
      });
      c.appendChild(bl);
    }
    if (f.fonte) {
      var nomes = f.fonte.split(' · ').map(function (x) { return (G17_FONTES[x] || x); }).join(' · ');
      c.appendChild(el('small', 'fonte', 'Fonte: ' + nomes));
    }
    c._ouvir = btnOuvir;
    return c;
  }

  function mostrar(f, pergunta, relacionados) {
    tirarInicio();
    var p = el('div', 'perg', pergunta || f.topico);
    $conv.appendChild(p);
    var card = cartao(f);
    if (relacionados && relacionados.length) {
      var rel = el('div', 'relac');
      rel.appendChild(el('small', null, 'Veja também:'));
      relacionados.forEach(function (x) { rel.appendChild(botao('chip', x.topico, function () { mostrar(x); })); });
      card.appendChild(rel);
    }
    card.appendChild(botaoMenu());
    $conv.appendChild(card);
    if (lerAlto) falar(f, card._ouvir);
    rolarPara(p);
  }

  function perguntar(texto) {
    texto = (texto || '').trim();
    if (!texto) return;
    var r = eng.responder(texto);
    if (!r.principal) {
      tirarInicio();
      var p = el('div', 'perg', texto);
      $conv.appendChild(p);
      var semResposta = cartao({ tema: 'Sem resposta', topico: 'Não consta no material', resposta: 'Fale com a coordenação pelo rádio.', passos: ['Não invente regras: na dúvida, peça ajuda imediatamente.', 'Tente outras palavras: área, local ou função.', 'Ou volte ao menu principal e navegue pelos temas.'] }, true);
      semResposta.appendChild(botaoMenu());
      $conv.appendChild(semResposta);
      if (lerAlto && tts) { pararAudio(); var u = new SpeechSynthesisUtterance('Não consta no material. Fale com a coordenação pelo rádio.'); u.lang = 'pt-BR'; if (vozBR) u.voice = vozBR; speechSynthesis.speak(u); }
      rolarPara(p);
      return;
    }
    mostrar(r.principal, texto, r.relacionados);
  }

  function abrirTema(tema) {
    tirarInicio();
    var p = el('div', 'perg', 'Tema: ' + tema);
    $conv.appendChild(p);
    var box = el('article', 'resp lista');
    box.appendChild(el('span', 'area', 'Tema'));
    box.appendChild(el('h2', null, tema));
    var wrap = el('div', 'lista-chips');
    eng.porTema(tema).forEach(function (f) { wrap.appendChild(botao('chip', f.topico, function () { mostrar(f); })); });
    box.appendChild(wrap);
    box.appendChild(botaoMenu());
    $conv.appendChild(box);
    rolarPara(p);
  }

  // ---------- tela inicial ----------
  var $destaque = document.getElementById('destaque');
  G17_FICHAS.filter(function (f) { return f.destaque; }).forEach(function (f) {
    $destaque.appendChild(el('h2', null, f.topico));
    (f.tabelas || []).forEach(function (t) { $destaque.appendChild(tabela(t)); });
    $destaque.appendChild(botao('chip', 'Ver como cobrar', function () { mostrar(f); }));
    $destaque.hidden = false;
  });
  document.getElementById('btnBasico').addEventListener('click', function () {
    mostrar(G17_FICHAS.filter(function (f) { return f.id === 'regras-basicas'; })[0]);
  });
  Object.keys(G17_TEMAS).forEach(function (k) {
    var tema = G17_TEMAS[k];
    var n = eng.porTema(tema).length;
    var b = botao('tema', '', function () { abrirTema(tema); });
    b.appendChild(el('span', 'tema-nome', tema));
    b.appendChild(el('span', 'tema-n', n + ' fichas'));
    $temas.appendChild(b);
  });

  $form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var t = $inp.value;
    $inp.value = '';
    $inp.blur();
    perguntar(t);
  });

  // ---------- pergunta por voz ----------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, ouvindo = false, finalTxt = '', enviado = false, timerAviso = null;
  var $status = document.getElementById('status');

  function aviso(txt, ms) {
    clearTimeout(timerAviso);
    $status.textContent = txt;
    $status.classList.add('on');
    if (ms) timerAviso = setTimeout(function () { $status.classList.remove('on'); }, ms);
  }
  function limparAviso() { clearTimeout(timerAviso); $status.classList.remove('on'); }
  function parar() { ouvindo = false; $mic.classList.remove('ouvindo'); $inp.placeholder = 'Pergunte aqui…'; }
  function enviarFala() {
    if (enviado) return;
    var t = $inp.value.trim();
    if (!t) return;
    enviado = true;
    $inp.value = '';
    perguntar(t);
  }

  var ERROS = {
    'not-allowed': 'Microfone bloqueado. Libere o microfone para este site nas configurações do navegador.',
    'service-not-allowed': 'Microfone bloqueado. Libere o microfone para este site nas configurações do navegador.',
    'audio-capture': 'Nenhum microfone encontrado. Feche outros apps que usam o microfone e tente de novo.',
    'network': 'A voz precisa de internet. Digite a pergunta.',
    'no-speech': 'Não ouvi nada. Toque no microfone e fale logo em seguida.',
    'language-not-supported': 'Voz em português indisponível neste aparelho. Digite a pergunta.'
  };

  function iniciar() {
    // instância nova a cada toque: evita travar depois de um erro
    rec = new SR();
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalTxt = ''; enviado = false; $inp.value = '';

    rec.onstart = function () { aviso('Ouvindo… fale sua pergunta.'); };
    rec.onresult = function (e) {
      var parcial = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalTxt += e.results[i][0].transcript;
        else parcial += e.results[i][0].transcript;
      }
      $inp.value = (finalTxt + ' ' + parcial).trim();
      if (finalTxt) { try { rec.stop(); } catch (x) {} }
    };
    rec.onerror = function (e) {
      parar();
      if (e.error === 'aborted') { limparAviso(); return; }
      aviso(ERROS[e.error] || 'Não consegui ouvir. Tente de novo ou digite.', 5000);
    };
    rec.onend = function () {
      parar();
      if ($inp.value.trim()) { limparAviso(); enviarFala(); }
      else if ($status.textContent.indexOf('Ouvindo') === 0) limparAviso();
    };

    try {
      rec.start();
      ouvindo = true;
      $mic.classList.add('ouvindo');
      $inp.placeholder = 'Ouvindo…';
    } catch (err) {
      parar();
      aviso('Não consegui abrir o microfone. Tente de novo.', 4000);
    }
  }

  if (!SR) {
    $mic.classList.add('indisp');
    $mic.addEventListener('click', function () {
      aviso('Este navegador não aceita voz. Abra o link no Chrome (Android) ou no Safari (iPhone).', 6000);
    });
  } else {
    $mic.addEventListener('click', function () {
      if (ouvindo) { try { rec.stop(); } catch (x) {} return; }
      pararVideos();
      // só interrompe a leitura se estiver falando; espera o áudio liberar o microfone
      if (tts && (speechSynthesis.speaking || speechSynthesis.pending)) {
        pararAudio();
        setTimeout(iniciar, 300);
      } else {
        iniciar();
      }
    });
  }
})();
