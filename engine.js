/* Motor de respostas — busca por palavras-chave com sinônimos e peso por relevância.
   Lê as fichas de conhecimento.js. Funciona 100% no navegador, sem internet e sem chave de API. */
(function (root) {
  var STOP = ('a o as os um uma uns umas de da do das dos e em no na nos nas para pra pro por com sem que qual quais ' +
    'como onde quando quem eu ele ela voce vc tu me se ser e eh esta estao tem ter ha la aqui ai isso esse essa este ' +
    'ao aos sobre fazer faco faz devo deve preciso precisa posso pode tenho ja mais muito tambem so nao sim ou ' +
    'cliente clientes pessoa pessoas alguem galpao 17 reveillon noite hoje favor oi ola bom boa dia tarde quanto custa fica ficam').split(' ');
  var STOPSET = {};
  STOP.forEach(function (w) { STOPSET[w] = 1; });

  // expressões de várias palavras -> token único
  var FRASES = [
    [/\bquanto (custam?|e|sai|ta|esta|estao)( (os? )?ingressos?| (para|pra) entrar)?\s*\??\s*$/g, 'precoingresso'],
    [/\bcartao\b.{0,25}\bnao (esta |ta )?(funciona|funcionando|passa|passando|le|lendo)\b/g, 'cartaodefeito'],
    [/\b(preco|valor|quanto (custa|e|sai|ta|esta)) (d?[ao] |uma? |para )?(mesa|camarote|mezanino|pista|entrada|ingressos? do reveillon)\b/g, 'precoingresso'],
    [/\bma?[yi] ?tapp?\b/g, 'mytapp'], [/lava ?jato/g, 'lavajato'], [/qr ?code/g, 'qrcode'], [/gov ?br/g, 'govbr'], [/meia ?noite/g, 'meianoite'],
    [/g ?store/g, 'gstore'], [/porco e prosa/g, 'porco prosa'], [/caixa movel/g, 'cxmovel'], [/cx movel/g, 'cxmovel'],
    [/de menor/g, 'menor'], [/menor de idade/g, 'menor'], [/boas vindas/g, 'boasvindas'], [/que horas/g, 'horario'],
    [/acabou o chope/g, 'barril'], [/acabou chope/g, 'barril'], [/b ?side/g, 'bside'], [/open ?bar/g, 'openbar'], [/open ?drinks?/g, 'opendrink']
  ];

  // sinônimo -> forma canônica
  var SIN = {
    chopp: 'chope', chop: 'chope', cerveja: 'chope', choperia: 'chope', torneira: 'bico',
    sanitario: 'banheiro', toalete: 'banheiro', toilet: 'banheiro', wc: 'banheiro', mictorio: 'banheiro',
    mezanino: 'camarote', vip: 'camarote',
    adolescente: 'menor', menino: 'menor', menina: 'menor',
    recarga: 'carga', carregar: 'carga', carregamento: 'carga', recarregar: 'carga', credito: 'carga', colocar: 'carga',
    totem: 'totens', autoatendimento: 'totens', maquina: 'totens',
    comer: 'comida', lanche: 'comida', petisco: 'comida', fome: 'comida', restaurante: 'comida', janta: 'comida',
    drinks: 'drink', coquetel: 'drink', caipirinha: 'drink', bar: 'drink',
    champanhe: 'espumante', champagne: 'espumante', champa: 'espumante',
    revistar: 'revista', mochila: 'revista', bolsa: 'revista', alforje: 'revista', arma: 'revista',
    caneca: 'copo', taca: 'taca', caldereta: 'caldereta',
    sujo: 'limpeza', limpar: 'limpeza', lixo: 'limpeza',
    reembolso: 'reembolso', estorno: 'reembolso', devolver: 'reembolso', devolucao: 'reembolso',
    caucao: 'caucao', ativacao: 'ativar', cadastrar: 'ativar', cadastro: 'ativar',
    show: 'banda', atracao: 'banda', musica: 'banda', palco: 'banda',
    hora: 'horario', horas: 'horario',
    concierges: 'concierge', recepcionista: 'recepcionista',
    upgrade: 'upgrade', upar: 'upgrade', melhorar: 'upgrade',
    ingressos: 'ingresso', bilhete: 'ingresso', entrada: 'entrada',
    policia: 'policial', pm: 'policial', militar: 'policial', distintivo: 'policial',
    chopeira: 'chopeira', chopeiro: 'chopeiro'
  };

  var NUMS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
    onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18,
    dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };

  function norm(s) {
    s = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/[^a-z0-9]+/g, ' ');
    FRASES.forEach(function (f) { s = s.replace(f[0], f[1]); });
    return s.replace(/\s+/g, ' ').trim();
  }

  // números por extenso -> dígitos ("trinta e cinco" -> "35")
  function numeros(s) {
    return s.replace(/\b(vinte|trinta|quarenta|cinquenta)( e (um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove))?\b/g,
      function (m, d, x, u) { return String(NUMS[d] + (u ? NUMS[u] : 0)); })
      .replace(/\b(mesa|concierge) (um|uma)\b/g, function (m, a) { return a + ' 1'; })
      .replace(/\b(dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove)\b/g,
        function (m) { return String(NUMS[m]); });
  }

  function stem(w) {
    if (/^\d+$/.test(w)) return w;
    if (w.length > 4 && /oes$/.test(w)) return w.slice(0, -3) + 'ao';
    if (w.length > 4 && /aes$/.test(w)) return w.slice(0, -3) + 'ao';
    if (w.length > 4 && /ns$/.test(w)) return w.slice(0, -2) + 'm';
    if (w.length > 4 && /es$/.test(w) && /[rsz]es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function canon(w) {
    var s = stem(w);
    return SIN[w] || SIN[s] || s;
  }

  function tokens(s, keepStop) {
    return norm(s).split(' ').filter(function (w) { return w && (keepStop || !STOPSET[w]); }).map(canon);
  }

  function textoFicha(f) {
    return [f.resposta].concat(f.passos || [], f.script || []).join(' ');
  }

  function Engine(fichas, mesas) {
    this.fichas = fichas;
    this.mesas = mesas;
    var df = {};
    this.idx = fichas.map(function (f) {
      var K = {}, T = {}, TT = {};
      tokens(f.k + ' ' + f.topico + ' ' + f.tema).forEach(function (t) { K[t] = 1; });
      tokens(f.topico).forEach(function (t) { TT[t] = 1; });
      tokens(textoFicha(f)).forEach(function (t) { T[t] = 1; });
      Object.keys(K).forEach(function (t) { df[t] = (df[t] || 0) + 1; });
      return { f: f, K: K, T: T, TT: TT };
    });
    this.df = df;
    this.N = fichas.length;
  }

  Engine.prototype.porTema = function (tema) {
    return this.fichas.filter(function (f) { return f.tema === tema; });
  };

  Engine.prototype.mesaDe = function (n) {
    var donos = [];
    var m = this.mesas;
    Object.keys(m).forEach(function (c) {
      m[c].forEach(function (r) { if (n >= r[0] && n <= r[1]) donos.push(c); });
    });
    return donos;
  };

  Engine.prototype.fichaMesa = function (n) {
    var donos = this.mesaDe(n);
    var f = { id: 'mesa-' + n, tema: 'Mesas', topico: 'Mesa ' + n, passos: [], fonte: 'DL · PR · MT' };
    if (!donos.length) {
      f.resposta = 'Mesa ' + n + ' não consta na divisão (mesas 1 a 59).';
      f.passos.push('Confirmar com a coordenação.');
    } else {
      f.resposta = 'Mesa ' + n + ': concierges ' + donos.join(' / ') + ', lado ' + (n <= 17 ? 'DIREITO' : 'ESQUERDO') + ' do palco.';
      if (donos.length > 1) f.passos.push('Confirmar com a coordenação qual concierge atende.');
      f.passos.push('Mesa do térreo: pulseira VERDE, espumante com 4 taças até 23h.');
    }
    return f;
  };

  Engine.prototype.responder = function (pergunta) {
    var q = numeros(norm(pergunta));
    var self = this;
    var out = { pergunta: pergunta, principal: null, relacionados: [] };

    // 1) Mesa por número
    var mm = q.match(/\bmesa(?:s)? (?:n |numero |no )?(\d{1,3})\b/);
    if (mm) out.principal = this.fichaMesa(parseInt(mm[1], 10));

    // 2) Busca por relevância
    var NUM_OK = { '150': 1, '300': 1, '10': 1, '18': 1, '23': 1, '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 };
    var qt = tokens(q).filter(function (t, i, a) {
      if (a.indexOf(t) !== i) return false;
      return !/^\d+$/.test(t) || NUM_OK[t];
    });
    var ranked = this.idx.map(function (x) {
      var s = 0;
      qt.forEach(function (t) {
        var w = Math.log(1 + self.N / (self.df[t] || 1));
        if (x.K[t]) s += 2 * w + (x.TT[t] ? 0.8 : 0);
        else if (x.T[t]) s += 0.8 * w;
      });
      return { f: x.f, s: s * (x.f.peso || 1) };
    }).sort(function (a, b) { return b.s - a.s; });

    var best = ranked[0];
    var MIN = 3.75;
    if (!out.principal) {
      if (!best || best.s < MIN) return out;
      out.principal = best.f;
      out.score = best.s;
      out.relacionados = ranked.slice(1, 3).filter(function (r) { return r.s >= best.s * 0.75 && r.s >= MIN; }).map(function (r) { return r.f; });
    } else {
      out.relacionados = ranked.slice(0, 2).filter(function (r) { return r.s >= MIN && r.f.id !== 'divisao-mesas'; }).map(function (r) { return r.f; }).slice(0, 1);
    }
    return out;
  };

  root.G17Engine = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = { Engine: Engine, norm: norm, tokens: tokens };
})(typeof window !== 'undefined' ? window : globalThis);
