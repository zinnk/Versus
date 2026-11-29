'use strict';

/* =========================================================
   Balanceador de Times — HTML + CSS + JS puro (GitHub Pages)
   ========================================================= */

const LS_KEY = 'balanceador-times-v1';
const ARQUIVO_JSON = 'jogadores.json';
const CUSTO_TROCA = 1.5;     // "custo" de trocar 2 jogadores de time durante uma substituição
const NOMES_TIME = { A: 'Time Azul', B: 'Time Laranja' };

// Usado só se o jogadores.json não puder ser lido (ex.: abrir o index.html direto do disco)
const EXEMPLO = {
  tamanhoTime: 5,
  jogadores: [
    { nome: 'Rafael Souza', ranking: 9, posicao: 'Pivô', foto: 'https://i.pravatar.cc/200?img=12' },
    { nome: 'Bruno Lima', ranking: 8, posicao: 'Ala', foto: 'https://i.pravatar.cc/200?img=13' },
    { nome: 'Thiago Alves', ranking: 8, posicao: 'Fixo', foto: 'https://i.pravatar.cc/200?img=14' },
    { nome: 'Diego Martins', ranking: 7, posicao: 'Goleiro', foto: 'https://i.pravatar.cc/200?img=15' },
    { nome: 'Lucas Ferreira', ranking: 7, posicao: 'Ala', foto: 'https://i.pravatar.cc/200?img=33' },
    { nome: 'Felipe Rocha', ranking: 6, posicao: 'Pivô', foto: 'https://i.pravatar.cc/200?img=51' },
    { nome: 'André Costa', ranking: 5, posicao: 'Fixo', foto: 'https://i.pravatar.cc/200?img=52' },
    { nome: 'Gustavo Ribeiro', ranking: 5, posicao: 'Goleiro', foto: 'https://i.pravatar.cc/200?img=53' },
    { nome: 'Marcos Pereira', ranking: 4, posicao: 'Ala', foto: 'https://i.pravatar.cc/200?img=54' },
    { nome: 'João Victor', ranking: 4, posicao: 'Ala', foto: 'https://i.pravatar.cc/200?img=56' },
    { nome: 'Pedro Henrique', ranking: 3, posicao: 'Fixo', foto: 'https://i.pravatar.cc/200?img=57' },
    { nome: 'Caio Mendes', ranking: 2, posicao: 'Pivô', foto: 'https://i.pravatar.cc/200?img=59' }
  ]
};

const state = {
  config: { tamanhoTime: 5, tolerancia: 1, ordemPresenca: 'nome' },
  jogadores: [],          // { id, nome, ranking, posicao, foto, disponivel }
  partida: null,          // { timeA: [ids], timeB: [ids], reservas: [ids] }
  ultimaReserva: [],      // quem ficou de fora no último sorteio (tem prioridade no próximo)
  assinaturaRepo: ''      // para avisar quando o jogadores.json do repositório mudar
};

/* ---------------- utilitários ---------------- */
const uid = () => Math.random().toString(36).slice(2, 10);
const shuffle = arr => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const sortearItem = arr => arr[Math.floor(Math.random() * arr.length)];
const soma = time => time.reduce((t, p) => t + p.ranking, 0);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byId = id => state.jogadores.find(j => j.id === id);
const iniciais = nome => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('') || '?';
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const fmtMedia = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const assinatura = txt => { let h = 0; for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) | 0; return String(h); };

/* ---------------- dados ---------------- */
function normalizarJogador(j) {
  return {
    id: j.id || uid(),
    nome: String(j.nome ?? 'Sem nome').trim() || 'Sem nome',
    ranking: Number(j.ranking) || 0,
    posicao: String(j.posicao ?? '').trim(),
    foto: String(j.foto ?? '').trim(),
    disponivel: j.disponivel !== false
  };
}

function carregarDeObjeto(obj) {
  const lista = Array.isArray(obj) ? obj : obj && obj.jogadores;
  if (!Array.isArray(lista)) throw new Error('O JSON precisa ter uma lista "jogadores".');
  state.jogadores = lista.map(j => normalizarJogador({ ...j, id: undefined }));
  if (!Array.isArray(obj) && obj.tamanhoTime) state.config.tamanhoTime = Math.max(1, Number(obj.tamanhoTime) || 5);
  state.partida = null;
  state.ultimaReserva = [];
}

function exportarObjeto() {
  return {
    tamanhoTime: state.config.tamanhoTime,
    jogadores: state.jogadores.map(({ nome, ranking, posicao, foto }) => ({ nome, ranking, posicao, foto }))
  };
}

function salvar() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* modo privado etc. */ }
}

function carregarLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    if (!Array.isArray(s.jogadores)) return false;
    Object.assign(state.config, s.config || {});
    state.jogadores = s.jogadores.map(normalizarJogador);
    state.partida = s.partida || null;
    state.ultimaReserva = s.ultimaReserva || [];
    state.assinaturaRepo = s.assinaturaRepo || '';
    limparPartida();
    return true;
  } catch (e) { return false; }
}

async function lerRepositorio() {
  const r = await fetch(`${ARQUIVO_JSON}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const txt = await r.text();
  return { obj: JSON.parse(txt), sig: assinatura(txt) };
}

// Remove da partida ids que não existem mais / reservas que não estão presentes
function limparPartida() {
  const P = state.partida;
  if (!P) return;
  const existe = id => !!byId(id);
  P.timeA = (P.timeA || []).filter(existe);
  P.timeB = (P.timeB || []).filter(existe);
  P.reservas = (P.reservas || []).filter(id => existe(id) && byId(id).disponivel);
}

/* =========================================================
   ALGORITMO DE BALANCEAMENTO
   ---------------------------------------------------------
   Nota de uma divisão (quanto MENOR, mais justa):
   - diferença da soma dos rankings entre os times
   - +0,5 por posição desequilibrada (ex.: 2 goleiros no mesmo time)
   - +100 se os 2 melhores jogadores caírem no mesmo time
   - +3 por jogador "do topo" (metade melhor) concentrado num time só
   Para até 22 jogadores testamos TODAS as divisões possíveis,
   pegamos as que ficam a até "Variedade" pontos da melhor e
   sorteamos uma delas — balanceado e aleatório ao mesmo tempo.
   ========================================================= */
function contexto(jogs, aleatorio) {
  const base = aleatorio ? shuffle(jogs) : [...jogs];        // embaralha para empates de ranking serem aleatórios
  const ord = base.sort((a, b) => b.ranking - a.ranking);
  const k = Math.floor(jogs.length / 2);
  return {
    craques: ord.slice(0, 2).map(p => p.id),
    topo: new Set(ord.slice(0, k).map(p => p.id)),
    topoMin: k % 2
  };
}

function avaliar(A, B, ctx) {
  let nota = Math.abs(soma(A) - soma(B));

  const pos = {};
  for (const p of A) { const k = p.posicao.toLowerCase(); if (k) pos[k] = (pos[k] || 0) + 1; }
  for (const p of B) { const k = p.posicao.toLowerCase(); if (k) pos[k] = (pos[k] || 0) - 1; }
  for (const k in pos) nota += Math.abs(pos[k]) * 0.5;

  if (ctx.craques.length === 2) {
    const c1 = A.some(p => p.id === ctx.craques[0]);
    const c2 = A.some(p => p.id === ctx.craques[1]);
    if (c1 === c2) nota += 100;
  }

  const ta = A.filter(p => ctx.topo.has(p.id)).length;
  const tb = B.filter(p => ctx.topo.has(p.id)).length;
  nota += Math.max(0, Math.abs(ta - tb) - ctx.topoMin) * 3;

  return nota;
}

function divisoesEquilibradas(jogs, tolerancia) {
  const n = jogs.length;
  const k = Math.floor(n / 2);
  const ctx = contexto(jogs, true);
  const res = [];

  if (n <= 22) {
    // força bruta: todas as combinações (com 10 jogadores são só 126)
    const idx = [];
    const rec = inicio => {
      if (idx.length === k) {
        const set = new Set(idx), A = [], B = [];
        jogs.forEach((p, i) => (set.has(i) ? A : B).push(p));
        res.push({ A, B, nota: avaliar(A, B, ctx) });
        return;
      }
      for (let i = inicio; i <= n - (k - idx.length); i++) {
        if (n % 2 === 0 && idx.length === 0 && i > 0) break; // evita divisões espelhadas
        idx.push(i); rec(i + 1); idx.pop();
      }
    };
    rec(0);
  } else {
    // muitos jogadores: busca local com vários recomeços aleatórios
    for (let t = 0; t < 300; t++) {
      const ord = shuffle(jogs);
      let A = ord.slice(0, k), B = ord.slice(k), nota = avaliar(A, B, ctx), melhorou = true;
      while (melhorou) {
        melhorou = false;
        for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
          const A2 = [...A], B2 = [...B];
          [A2[i], B2[j]] = [B[j], A[i]];
          const n2 = avaliar(A2, B2, ctx);
          if (n2 < nota - 1e-9) { A = A2; B = B2; nota = n2; melhorou = true; }
        }
      }
      res.push({ A, B, nota });
    }
  }

  let melhor = Infinity;
  for (const r of res) if (r.nota < melhor) melhor = r.nota;
  return res.filter(r => r.nota <= melhor + tolerancia + 1e-9);
}

// Escolhe o melhor reserva para entrar no time "alvo" (pode trocar 1 par de jogadores entre os times se isso equilibrar mais)
function melhorEntrada(alvo) {
  const P = state.partida;
  const A0 = P.timeA.map(byId), B0 = P.timeB.map(byId);
  const reservas = P.reservas.map(byId).filter(j => j && j.disponivel);
  const opcoes = [];

  for (const r of reservas) {
    const A1 = alvo === 'A' ? [...A0, r] : A0;
    const B1 = alvo === 'B' ? [...B0, r] : B0;
    const ctx = contexto([...A1, ...B1], false);
    opcoes.push({ r, A: A1, B: B1, nota: avaliar(A1, B1, ctx), troca: null });

    for (let i = 0; i < A1.length; i++) for (let j = 0; j < B1.length; j++) {
      const A2 = [...A1], B2 = [...B1];
      [A2[i], B2[j]] = [B1[j], A1[i]];
      opcoes.push({ r, A: A2, B: B2, nota: avaliar(A2, B2, ctx) + CUSTO_TROCA, troca: [A1[i], B1[j]] });
    }
  }
  if (!opcoes.length) return null;

  let melhor = Infinity;
  for (const o of opcoes) if (o.nota < melhor) melhor = o.nota;
  return sortearItem(opcoes.filter(o => o.nota <= melhor + 1e-9));
}

function aplicarEntrada(op) {
  const P = state.partida;
  P.timeA = op.A.map(p => p.id);
  P.timeB = op.B.map(p => p.id);
  P.reservas = P.reservas.filter(id => id !== op.r.id);
}

function mensagemEntrada(op) {
  const time = op.A.includes(op.r) ? 'A' : 'B';
  let msg = `<b>${esc(op.r.nome)}</b> entrou no ${NOMES_TIME[time]}.`;
  if (op.troca) msg += ` Para manter o equilíbrio, <b>${esc(op.troca[0].nome)}</b> e <b>${esc(op.troca[1].nome)}</b> trocaram de time.`;
  return msg;
}

/* ---------------- ações ---------------- */
function sortear() {
  const disp = state.jogadores.filter(j => j.disponivel);
  if (disp.length < 2) return toast('Marque pelo menos 2 jogadores como presentes.', 'erro');

  const vagas = state.config.tamanhoTime * 2;
  let jogam = disp, reservas = [];
  if (disp.length > vagas) {
    // quem ficou de fora na rodada anterior tem prioridade para jogar agora
    const sentou = new Set(state.ultimaReserva);
    const fila = [...shuffle(disp.filter(j => sentou.has(j.id))), ...shuffle(disp.filter(j => !sentou.has(j.id)))];
    jogam = fila.slice(0, vagas);
    reservas = fila.slice(vagas);
  }

  const op = sortearItem(divisoesEquilibradas(jogam, state.config.tolerancia));
  const [A, B] = Math.random() < 0.5 ? [op.A, op.B] : [op.B, op.A];
  state.partida = { timeA: A.map(p => p.id), timeB: B.map(p => p.id), reservas: reservas.map(p => p.id) };
  state.ultimaReserva = reservas.map(p => p.id);
  salvar(); renderPartida(true);

  const dif = Math.abs(soma(A) - soma(B));
  let msg = `Times sorteados! Diferença de <b>${dif}</b> ponto${dif === 1 ? '' : 's'}.`;
  if (disp.length < vagas) msg += ` Só ${disp.length} presentes, então os times ficaram menores.`;
  toast(msg, disp.length < vagas ? 'aviso' : '');
}

function rebalancear() {
  const P = state.partida;
  if (!P) return toast('Sorteie os times primeiro.', 'aviso');
  const jogs = [...P.timeA, ...P.timeB].map(byId);
  if (jogs.length < 2) return;
  const op = sortearItem(divisoesEquilibradas(jogs, state.config.tolerancia));
  P.timeA = op.A.map(p => p.id);
  P.timeB = op.B.map(p => p.id);
  salvar(); renderPartida(true);
  const dif = Math.abs(soma(op.A) - soma(op.B));
  toast(`Times rebalanceados. Diferença de <b>${dif}</b> ponto${dif === 1 ? '' : 's'}.`);
}

// Jogador saiu do jogo: vira "ausente" e o melhor reserva entra
function sair(id) {
  const P = state.partida;
  const j = byId(id);
  if (!P || !j) return;
  j.disponivel = false;

  const alvo = P.timeA.includes(id) ? 'A' : P.timeB.includes(id) ? 'B' : null;
  if (!alvo) {
    P.reservas = P.reservas.filter(x => x !== id);
    salvar(); return renderPartida();
  }
  const chave = alvo === 'A' ? 'timeA' : 'timeB';
  P[chave] = P[chave].filter(x => x !== id);

  const op = melhorEntrada(alvo);
  if (!op) {
    salvar(); renderPartida();
    return toast(`<b>${esc(j.nome)}</b> saiu. Não há reservas, então o ${NOMES_TIME[alvo]} ficou com ${P[chave].length}.`, 'aviso');
  }
  aplicarEntrada(op);
  salvar(); renderPartida();
  toast(`<b>${esc(j.nome)}</b> saiu. ${mensagemEntrada(op)}`);
}

// Enquanto houver vaga em algum time e reserva disponível, completa mantendo o equilíbrio
function completarTimes() {
  const P = state.partida;
  if (!P) return;
  const tam = state.config.tamanhoTime;
  while (P.reservas.length && (P.timeA.length < tam || P.timeB.length < tam)) {
    const alvo = P.timeA.length <= P.timeB.length ? 'A' : 'B';
    const op = melhorEntrada(alvo);
    if (!op) break;
    aplicarEntrada(op);
    toast(mensagemEntrada(op));
  }
}

function alternarPresenca(id) {
  const j = byId(id);
  if (!j) return;
  const P = state.partida;
  if (j.disponivel) {
    if (P && (P.timeA.includes(id) || P.timeB.includes(id))) return sair(id);
    j.disponivel = false;
    if (P) P.reservas = P.reservas.filter(x => x !== id);
  } else {
    j.disponivel = true;
    if (P && !P.reservas.includes(id)) { P.reservas.push(id); completarTimes(); }
  }
  salvar(); renderPartida();
}

/* ---------------- renderização ---------------- */
function avatar(p, cls = '') {
  const img = p.foto ? `<img src="${esc(p.foto)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  return `<div class="avatar ${cls}" data-ini="${esc(iniciais(p.nome))}">${img}</div>`;
}

function classeRank(r) {
  const vals = state.jogadores.map(j => j.ranking);
  const max = Math.max(...vals), min = Math.min(...vals);
  if (max === min) return 'r-medio';
  const t = (r - min) / (max - min);
  return t >= 0.66 ? 'r-alto' : t >= 0.33 ? 'r-medio' : 'r-baixo';
}

function renderTime(el, ids, letra) {
  const jogs = ids.map(byId).filter(Boolean).sort((a, b) => b.ranking - a.ranking);
  const total = soma(jogs);
  const media = fmtMedia.format(jogs.length ? total / jogs.length : 0);
  el.innerHTML = `
    <div class="time-topo">
      <div><span class="time-tag">${NOMES_TIME[letra]}</span><h3>${jogs.length} jogador${jogs.length === 1 ? '' : 'es'}</h3></div>
      <div class="time-total"><b>${total}</b><span>média ${media}</span></div>
    </div>
    <ul class="lista">
      ${jogs.map((p, i) => `
        <li class="jogador" style="animation-delay:${i * 40}ms">
          ${avatar(p)}
          <div class="info"><strong>${esc(p.nome)}</strong><span class="pos">${esc(p.posicao || '—')}</span></div>
          <span class="rank ${classeRank(p.ranking)}" title="Ranking">${p.ranking}</span>
          <button class="btn-sair" data-sair="${p.id}" title="Jogador saiu: entra o melhor reserva" aria-label="${esc(p.nome)} saiu">Saiu</button>
        </li>`).join('') || '<li class="vazio">Sem jogadores</li>'}
    </ul>`;
}

// animar = true só quando os times mudam de verdade (sorteio/rebalanceio), para não repetir a animação a cada clique
function renderPartida(animar = false) {
  const P = state.partida;
  const disp = state.jogadores.filter(j => j.disponivel).length;
  const tam = state.config.tamanhoTime;

  document.getElementById('resumo').innerHTML =
    `<b>${disp}</b> presentes de ${state.jogadores.length} · partida <b>${tam}x${tam}</b> · ${plural(Math.max(0, disp - tam * 2), 'reserva', 'reservas')}`;
  document.getElementById('tolerancia').value = state.config.tolerancia;
  document.getElementById('tolValor').textContent = state.config.tolerancia;

  const placar = document.getElementById('placar');
  const times = document.getElementById('times');

  if (!P) {
    placar.className = 'placar vazio';
    placar.innerHTML = '<strong>Pronto para o jogo?</strong>Marque quem está presente lá embaixo e clique em <b>Sortear times</b>.';
    times.classList.add('oculto');
  } else {
    const A = P.timeA.map(byId), B = P.timeB.map(byId);
    const sA = soma(A), sB = soma(B), dif = Math.abs(sA - sB);
    const pct = sA + sB ? (sA / (sA + sB)) * 100 : 50;
    const [cls, label] = dif === 0 ? ['ok', 'Equilíbrio perfeito']
      : dif <= 2 ? ['ok', `Bem equilibrado · diferença de ${dif}`]
      : dif <= 5 ? ['meio', `Diferença de ${dif} pontos`]
      : ['ruim', `Desequilibrado · diferença de ${dif}`];
    placar.className = 'placar';
    placar.innerHTML = `
      <div class="placar-num a">${sA}<small>${NOMES_TIME.A}</small></div>
      <div class="balanca"><div class="barra-eq"><i style="width:${pct}%"></i></div><span class="eq-label ${cls}">${label}</span></div>
      <div class="placar-num b">${sB}<small>${NOMES_TIME.B}</small></div>`;
    times.classList.remove('oculto');
    times.classList.toggle('animar', animar);
    renderTime(document.getElementById('timeA'), P.timeA, 'A');
    renderTime(document.getElementById('timeB'), P.timeB, 'B');
  }

  // reservas
  const reservas = P ? P.reservas.map(byId).filter(Boolean) : [];
  document.getElementById('reservas').innerHTML = reservas.length
    ? reservas.sort((a, b) => b.ranking - a.ranking).map(p => `
        <div class="reserva">${avatar(p)}<div><strong>${esc(p.nome)}</strong><span class="pos">${esc(p.posicao || '—')} · ranking ${p.ranking}</span></div></div>`).join('')
    : `<p class="vazio">${P ? 'Nenhum reserva no momento.' : 'Os reservas aparecem aqui depois do sorteio.'}</p>`;

  // presença
  const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
  const porRanking = (a, b) => b.ranking - a.ranking || porNome(a, b);
  document.getElementById('ordemPresenca').value = state.config.ordemPresenca;
  document.getElementById('presenca').innerHTML = [...state.jogadores]
    .sort(state.config.ordemPresenca === 'ranking' ? porRanking : porNome)
    .map(j => `<button class="chip ${j.disponivel ? 'on' : 'off'}" data-presenca="${j.id}" aria-pressed="${j.disponivel}" title="${j.disponivel ? 'Presente: clique para marcar ausente' : 'Ausente: clique para marcar presente'}">
        ${avatar(j)}<span>${esc(j.nome)}</span><b class="rank ${classeRank(j.ranking)}">${j.ranking}</b></button>`).join('')
    || '<p class="vazio">Nenhum jogador cadastrado. Vá em "Editar jogadores".</p>';
}

function renderEditor() {
  document.getElementById('tamanhoTime').value = state.config.tamanhoTime;

  const posicoes = [...new Set(state.jogadores.map(j => j.posicao).filter(Boolean))];
  document.getElementById('listaPosicoes').innerHTML = posicoes.map(p => `<option value="${esc(p)}">`).join('');

  document.getElementById('tabela').innerHTML = `
    <div class="linha cabecalho"><span>Foto</span><span>Nome</span><span>Ranking</span><span>Posição</span><span>Link da foto</span><span></span></div>
    ${state.jogadores.map(j => `
      <div class="linha" data-id="${j.id}">
        ${avatar(j)}
        <input data-campo="nome" value="${esc(j.nome)}" placeholder="Ex.: João Silva…" aria-label="Nome" autocomplete="off">
        <input data-campo="ranking" type="number" step="1" inputmode="numeric" value="${j.ranking}" aria-label="Ranking de ${esc(j.nome)}">
        <input data-campo="posicao" list="listaPosicoes" value="${esc(j.posicao)}" placeholder="Ex.: Ala…" aria-label="Posição de ${esc(j.nome)}" autocomplete="off">
        <input data-campo="foto" type="url" value="${esc(j.foto)}" placeholder="Ex.: https://site.com/foto.jpg…" aria-label="Link da foto de ${esc(j.nome)}" autocomplete="off" spellcheck="false">
        <button class="btn-del" data-remover="${j.id}" aria-label="Remover ${esc(j.nome)}">Remover</button>
      </div>`).join('')}`;
  atualizarJsonBruto();
}

function atualizarJsonBruto() {
  const ta = document.getElementById('jsonBruto');
  if (document.activeElement !== ta) ta.value = JSON.stringify(exportarObjeto(), null, 2);
}

// fixo = true: não some sozinho (toasts com botão de ação); quem chama usa el.fechar()
function toast(html, tipo = '', fixo = false) {
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.innerHTML = html;
  document.getElementById('toasts').appendChild(el);
  el.fechar = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 300); };
  if (fixo) return el;
  let timer = setTimeout(el.fechar, 5000);
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => { timer = setTimeout(el.fechar, 2000); });
  return el;
}

const confirmaPerderPartida = () => !state.partida || confirm('Isso apaga a partida em andamento. Continuar?');

/* ---------------- eventos ---------------- */
function trocarAba(aba) {
  document.querySelectorAll('.aba').forEach(b => {
    const ativa = b.dataset.aba === aba;
    b.classList.toggle('ativa', ativa);
    ativa ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  });
  history.replaceState(null, '', `#${aba}`);
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('ativa', v.id === `view-${aba}`));
  aba === 'editor' ? renderEditor() : renderPartida();
}

function ligarEventos() {
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-aba],[data-sair],[data-presenca],[data-remover]');
    if (!t) return;
    if (t.dataset.aba) trocarAba(t.dataset.aba);
    else if (t.dataset.sair) sair(t.dataset.sair);
    else if (t.dataset.presenca) alternarPresenca(t.dataset.presenca);
    else if (t.dataset.remover) {
      const j = byId(t.dataset.remover);
      if (!j || !confirm(`Remover ${j.nome}?`)) return;
      state.jogadores = state.jogadores.filter(x => x.id !== j.id);
      limparPartida(); completarTimes(); salvar(); renderEditor();
    }
  });

  document.getElementById('btnSortear').addEventListener('click', sortear);
  document.getElementById('btnRebalancear').addEventListener('click', rebalancear);
  document.getElementById('ordemPresenca').addEventListener('change', e => {
    state.config.ordemPresenca = e.target.value;
    salvar(); renderPartida();
  });
  document.getElementById('btnLimpar').addEventListener('click', () => {
    if (!state.partida) return toast('Não há times para limpar.', 'aviso');
    if (!confirm('Limpar os dois times e os reservas?')) return;
    state.partida = null;
    salvar(); renderPartida();
    toast('Times e reservas limpos.');
  });
  document.getElementById('tolerancia').addEventListener('input', e => {
    state.config.tolerancia = Number(e.target.value);
    document.getElementById('tolValor').textContent = e.target.value;
    salvar();
  });

  // edição inline da tabela
  document.getElementById('tabela').addEventListener('input', e => {
    const campo = e.target.dataset.campo;
    const linha = e.target.closest('.linha');
    const j = linha && byId(linha.dataset.id);
    if (!campo || !j) return;
    j[campo] = campo === 'ranking' ? (Number(e.target.value) || 0) : e.target.value;
    salvar(); atualizarJsonBruto();
  });
  // avatar só é refeito ao sair do campo, para não baixar a foto a cada tecla
  document.getElementById('tabela').addEventListener('change', e => {
    const campo = e.target.dataset.campo;
    const linha = e.target.closest('.linha');
    const j = linha && byId(linha.dataset.id);
    if (j && (campo === 'foto' || campo === 'nome')) linha.querySelector('.avatar').outerHTML = avatar(j);
  });

  document.getElementById('tamanhoTime').addEventListener('change', e => {
    state.config.tamanhoTime = Math.max(1, Math.min(15, Number(e.target.value) || 5));
    e.target.value = state.config.tamanhoTime;
    salvar(); atualizarJsonBruto();
  });

  document.getElementById('btnAdicionar').addEventListener('click', () => {
    state.jogadores.push(normalizarJogador({ nome: 'Novo jogador', ranking: 5, posicao: '', foto: '' }));
    salvar(); renderEditor();
    const inputs = document.querySelectorAll('#tabela input[data-campo=nome]');
    const ult = inputs[inputs.length - 1];
    ult.focus(); ult.select();
  });

  document.getElementById('btnAplicarJson').addEventListener('click', () => {
    if (!confirmaPerderPartida()) return;
    try {
      carregarDeObjeto(JSON.parse(document.getElementById('jsonBruto').value));
      salvar(); renderEditor();
      toast(`JSON aplicado: <b>${state.jogadores.length}</b> jogadores carregados.`);
    } catch (err) {
      toast(`JSON inválido: ${esc(err.message)}`, 'erro');
    }
  });

  document.getElementById('btnBaixar').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(exportarObjeto(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = ARQUIVO_JSON;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Arquivo baixado. Substitua o <b>jogadores.json</b> no repositório para publicar a lista.');
  });

  document.getElementById('btnImportar').addEventListener('click', () => document.getElementById('inputArquivo').click());
  document.getElementById('inputArquivo').addEventListener('change', e => {
    const arq = e.target.files[0];
    if (!arq) return;
    if (!confirmaPerderPartida()) { e.target.value = ''; return; }
    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        carregarDeObjeto(JSON.parse(leitor.result));
        salvar(); renderEditor();
        toast(`Importado: <b>${state.jogadores.length}</b> jogadores.`);
      } catch (err) { toast(`Não consegui ler o arquivo: ${esc(err.message)}`, 'erro'); }
    };
    leitor.readAsText(arq);
    e.target.value = '';
  });

  document.getElementById('btnRestaurar').addEventListener('click', async () => {
    if (!confirm('Isso troca os jogadores salvos neste navegador pelos do jogadores.json do repositório. Continuar?')) return;
    try {
      const { obj, sig } = await lerRepositorio();
      carregarDeObjeto(obj);
      state.assinaturaRepo = sig;
      salvar(); renderEditor();
      toast('Lista restaurada a partir do repositório.');
    } catch (err) { toast('Não consegui ler o <b>jogadores.json</b> do repositório. Abra o site pelo GitHub Pages (ou um servidor local) e tente de novo.', 'erro'); }
  });
}

/* ---------------- início ---------------- */
async function iniciar() {
  ligarEventos();
  const temLocal = carregarLocal();

  if (!temLocal) {
    try {
      const { obj, sig } = await lerRepositorio();
      carregarDeObjeto(obj);
      state.assinaturaRepo = sig;
    } catch (e) {
      carregarDeObjeto(EXEMPLO);
      toast('Não consegui ler o <b>jogadores.json</b> (abra pelo GitHub Pages ou por um servidor local). Usando dados de exemplo.', 'aviso');
    }
    salvar();
  } else {
    // avisa se o arquivo do repositório mudou desde a última vez
    lerRepositorio().then(({ sig }) => {
      if (state.assinaturaRepo && sig !== state.assinaturaRepo) {
        const t = toast('O <b>jogadores.json</b> do repositório foi atualizado.<div class="toast-acoes"><button class="btn" data-acao="carregar">Carregar lista nova</button><button class="btn ghost" data-acao="fechar">Fechar</button></div>', 'aviso', true);
        t.querySelector('[data-acao=carregar]').onclick = () => { t.fechar(); document.getElementById('btnRestaurar').click(); };
        t.querySelector('[data-acao=fechar]').onclick = t.fechar;
      } else if (!state.assinaturaRepo) {
        state.assinaturaRepo = sig; salvar();
      }
    }).catch(() => {});
  }
  renderPartida();
  if (location.hash === '#editor') trocarAba('editor');
}

if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', iniciar);
