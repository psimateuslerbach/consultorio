'use strict';
// Arranque: tela de senha (cofre), bloqueio automático, restauração de
// backup, dados fictícios para teste e service worker.

// No iPhone, o Safari e o app da Tela de Início guardam dados separados
const NO_IPHONE = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALADO = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

function initLock() {
  const existe = vaultExists();
  $('.lock-logo').src = MARCA.logoApp;
  $('#lock-dica').hidden = existe || !NO_IPHONE || INSTALADO;
  $('#lock-dica').textContent = 'Antes de criar a senha: toque em Compartilhar e depois em "Adicionar à Tela de Início", e abra o Consultório por lá. O que for criado aqui no Safari não aparece no app instalado e pode ser apagado pelo sistema.';
  $('#lock-msg').textContent = existe ? 'Digite sua senha para abrir.' : 'Primeiro acesso: crie uma senha. Ela criptografa todos os dados deste aparelho e não tem recuperação.';
  $('#lock-voltar').hidden = !REG?.restaurado;
  if (AVISO_COFRE) { $('#lock-dica').hidden = false; $('#lock-dica').textContent = AVISO_COFRE; }
  $('#lock-pass2').hidden = existe;
  $('#lock-pass2').required = !existe;
  $('#lock-btn').textContent = existe ? 'Entrar' : 'Criar cofre';
  $('#lock-err').textContent = cryptoDisponivel() ? '' : 'Este navegador bloqueou a criptografia. Abra pelo atalho "Abrir Consultório" (endereço localhost).';
  $('#lock-pass').value = ''; $('#lock-pass2').value = '';
  setTimeout(() => $('#lock-pass').focus(), 50);
}

// Uma aba por vez: duas abertas gravariam uma por cima da outra. Quem entra
// pede a vez, e a outra salva e se bloqueia antes.
const CANAL = 'BroadcastChannel' in window ? new BroadcastChannel('consultorio-abas') : null;
CANAL?.addEventListener('message', async ({ data }) => {
  if (data !== 'pede' || !D) return;
  CANAL.postMessage('aguarde');
  const saiu = await salvarETrancar('O Consultório foi aberto em outra aba. Esta foi salva e bloqueada.');
  CANAL.postMessage(saiu ? 'pronto' : 'recusa');
});
function pedirVez() {
  if (!CANAL) return Promise.resolve(false);
  return new Promise((ok, erro) => {
    let outra = false, t = setTimeout(fim, 300);
    function fim() { clearTimeout(t); CANAL.removeEventListener('message', ouvir); ok(outra); }
    function ouvir({ data }) {
      if (data === 'aguarde') { outra = true; clearTimeout(t); t = setTimeout(fim, 6000); }
      if (data === 'pronto') fim();
      if (data === 'recusa') { clearTimeout(t); CANAL.removeEventListener('message', ouvir); erro(new Error('Há outra aba aberta com alterações que não foram salvas. Resolva por lá primeiro.')); }
    }
    CANAL.addEventListener('message', ouvir); CANAL.postMessage('pede');
  });
}

$('#lock-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const s1 = $('#lock-pass').value, s2 = $('#lock-pass2').value;
  const btn = $('#lock-btn'); btn.disabled = true;
  try {
    const haviaCofre = vaultExists();
    if (haviaCofre) {
      let aberto = await desbloquearCofre(s1);
      if (await pedirVez()) { await carregarCofre(); aberto = await desbloquearCofre(s1); }
      KEY = aberto.key; D = migrar(aberto.dados);
      registrar('Entrou no sistema');
    } else {
      if (s1.length < 12) throw new Error('Use pelo menos 12 caracteres. Uma frase com 4 palavras sem relação entre si é fácil de lembrar e forte.');
      if (s1 !== s2) throw new Error('As senhas não são iguais.');
      await pedirVez(); await carregarCofre();
      if (vaultExists()) { initLock(); throw new Error('Já existe um cofre neste navegador. Entre com a senha dele.'); }
      const novo = dadosPadrao();
      KEY = await criarCofre(s1, novo); D = novo;
      registrar('Cofre criado');
    }
    abrirApp();
  } catch (e) {
    $('#lock-err').textContent = e.name === 'OperationError' || !e.message ? 'Senha incorreta.' : e.message;
  } finally { btn.disabled = false; }
});
$('#lock-restore').addEventListener('click', () => escolherBackup(false));
$('#lock-voltar').addEventListener('click', async () => {
  try { await voltarRegistro(); initLock(); $('#lock-msg').textContent = 'Voltei aos dados de antes da restauração. Entre com a senha deles.'; }
  catch (e) { $('#lock-err').textContent = `Não consegui voltar: ${e.message}.`; }
});

function abrirApp() {
  $('#lock').hidden = true; $('#app').hidden = false;
  gerarAutomaticos(); persistir();
  marcarAtividade();
  navigator.storage?.persist?.().catch(() => {}); // pede ao navegador para não descartar o cofre
  go('painel');
}
function trancar(aviso) {
  D = null; KEY = null; GER = null;
  PILHA.length = 0; desenharFolha(); fecharDoc();
  $('#main').innerHTML = ''; $('#busca').value = '';
  $('#app').hidden = true; $('#lock').hidden = false;
  initLock();
  if (aviso) $('#lock-msg').textContent = aviso;
}
// Não bloqueia se a última gravação falhou: os dados só existem na memória
async function salvarETrancar(aviso) {
  concluirAutosave(); await salvando;
  if (falhaAoSalvar) { if (!PILHA.length) avisarFalha(); return false; }
  trancar(aviso); return true;
}
ACT.trancar = () => salvarETrancar();
// No celular o app pode ser encerrado em segundo plano: grava antes de sair
document.addEventListener('visibilitychange', () => { if (document.hidden && D) concluirAutosave(); });

// Bloqueio automático por inatividade
let ultimaAtividade = Date.now();
function marcarAtividade() { ultimaAtividade = Date.now(); }
['pointerdown', 'keydown', 'scroll'].forEach(t => document.addEventListener(t, marcarAtividade, { passive: true }));
setInterval(() => { if (D && Date.now() - ultimaAtividade > (D.config.autoLock || 15) * 60000) salvarETrancar(); }, 20000);

// Restaurar backup (arquivo .json exportado em Minha clínica)
function escolherBackup(dentroDoApp) {
  const inp = $('#file-in');
  inp.accept = '.json,application/json'; inp.value = '';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const rec = JSON.parse(await f.text());
      if (!rec.salt || !rec.iv || !rec.ciphertext) throw new Error();
      if (vaultExists() && !confirma('Restaurar este backup substitui TODOS os dados atuais deste aparelho. Continuar?')) return;
      if (dentroDoApp && !await salvarETrancar()) return;
      await pedirVez(); await carregarCofre();
      await restaurarRegistro(rec);
      initLock();
      $('#lock-msg').textContent = 'Backup restaurado. Entre com a senha do backup.';
    } catch (e) { toast(e instanceof SyntaxError || !e.message ? 'Arquivo de backup inválido.' : e.message); }
  };
  inp.click();
}

// ------------------------------------------------------------
// Dados fictícios
// ------------------------------------------------------------
ACT.carregarExemplo = () => {
  if (D.clientes.some(c => c.demo)) { toast('Os dados fictícios já estão carregados.'); return; }
  const ini = addDias(inicioSemana(hoje()), -35);
  const primeiraEm = w => addDias(ini, (w - diaSemana(ini) + 7) % 7);
  const novo = (extra, ad) => { const c = clienteNovo({ demo: true, inicio: ini, ...extra }); Object.assign(c.adicionais, ad); D.clientes.push(c); return c; };
  const ana = novo({ nome: 'Ana Exemplo', celular: '(61) 90000-0001', email: 'ana@exemplo.test', cpf: '000.000.001-91', nascimento: '1991-' + hoje().slice(5, 7) + '-18', plano: { tipo: 'sessao', valor: 200, vencimento: 'dia', diaVenc: 10, forma: 'pix' } }, { origem: 'Indicação', tags: ['manhã'], cor: '#629ADD' });
  const bruno = novo({ nome: 'Bruno Fictício', celular: '(61) 90000-0002', cpf: '000.000.002-72', nascimento: '1984-07-02', modalidade: 'online', plano: { tipo: 'mensal', valor: 720, vencimento: 'dia', diaVenc: 10, forma: 'transferencia' } }, { origem: 'Instagram', cor: '#5D8740' });
  const clara = novo({ nome: 'Clara Teste', nascimento: '2012-05-20', grupo: 'adolescente', plano: { tipo: 'sessao', valor: 180, vencimento: 'depois', diaVenc: 10, forma: 'pix' },
    responsavel: { ativo: true, nome: 'Marta Teste', parentesco: 'mãe', cpf: '000.000.003-53', celular: '(61) 90000-0003', email: 'marta@exemplo.test', cobranca: true, lembretes: true } }, { origem: 'Escola', tags: ['adolescente'], cor: '#D9A56B' });
  novo({ nome: 'Diego Modelo', status: 'espera', inicio: '', celular: '(61) 90000-0004', plano: { tipo: 'sessao', valor: 200, vencimento: 'dia', diaVenc: 10, forma: 'pix' } }, { origem: 'Google', cor: '#7A5BA6' });
  const serie = (c, w, inicio, freq) => D.series.push({ id: uid(), clienteId: c.id, inicio, fim: somaMin(inicio, 50), modalidade: c.modalidade, servicoId: servicoPadrao().id, valor: c.plano.tipo === 'sessao' ? c.plano.valor : 0, freq, termino: { tipo: 'nunca' }, proxima: primeiraEm(w), geradas: 0, encerrada: false, demo: true });
  serie(ana, 2, '09:00', 'semanal'); serie(bruno, 4, '18:00', 'semanal'); serie(clara, 1, '16:00', 'quinzenal');
  gerarAutomaticos();
  const passadas = c => sessoesDo(c.id).filter(s => s.data < hoje());
  const evol = ['Sessão fictícia de teste. Retoma o tema do trabalho e da rotina; associa com lembranças da casa dos avós.', 'Sessão fictícia de teste. Fala pouco no início; depois traz um sonho recente e o relaciona à mudança de cidade.', 'Sessão fictícia de teste. Comenta o fim de semana em família; silêncio longo ao falar do irmão.'];
  [ana, bruno, clara].forEach(c => passadas(c).forEach((s, i, arr) => {
    s.situacao = 'presente';
    if (i < arr.length - 1) s.campos.evolucao = evol[i % evol.length];
    if (i === 0) s.campos.anotacoes = 'Anotação privada fictícia: não entra no prontuário.';
  }));
  const pa = passadas(ana);
  if (pa.length > 3) { pa[2].situacao = 'ausente'; pa[2].cobrar = true; pa[2].motivo = 'Avisou em cima da hora (fictício).'; pa[2].campos = {}; }
  if (pa.length) { const u = pa[pa.length - 1]; u.situacao = 'agendado'; u.campos = {}; }
  const pb = passadas(bruno); if (pb.length > 2) { pb[1].situacao = 'cancelou_prof'; pb[1].motivo = 'Congresso (fictício).'; pb[1].campos = {}; }
  const pagaveis = pa.filter(s => cobravel(s)).slice(0, -2);
  if (pagaveis.length) { const pg = registrarPagamento({ clienteId: ana.id, sessaoIds: pagaveis.map(s => s.id), data: addDias(pagaveis[pagaveis.length - 1].data, 1), formaId: 'pix', recibo: 'manual' }); gerarReciboPagamento(pg); }
  const pc = passadas(clara).filter(cobravel);
  if (pc.length) registrarPagamento({ clienteId: clara.id, sessaoIds: [pc[0].id], data: addDias(pc[0].data, 1), formaId: 'pix', recibo: 'rs' });
  const mensAnt = D.lancamentos.find(l => l.clienteId === bruno.id && l.venc < mesDe(hoje()));
  if (mensAnt) registrarPagamento({ clienteId: bruno.id, lancIds: [mensAnt.id], data: mensAnt.venc, formaId: 'transferencia', recibo: 'nenhum' });
  const mk = mesDe(hoje());
  const serieAluguel = uid();
  for (let i = -1; i < 3; i++) { const venc = addMesKey(mk, i) + '-05'; D.lancamentos.push({ id: uid(), demo: true, serieId: serieAluguel, tipo: 'despesa', prop: 'clinica', categoriaId: 'c-aluguel', descricao: 'Aluguel da sala (fictício)', valor: 900, venc, pagoEm: venc < hoje() ? venc : null }); }
  D.lancamentos.push({ id: uid(), demo: true, tipo: 'despesa', prop: 'clinica', categoriaId: 'c-supervisao', descricao: 'Supervisão (fictício)', valor: 300, venc: addDias(hoje(), -3), pagoEm: addDias(hoje(), -3) });
  D.lancamentos.push({ id: uid(), demo: true, tipo: 'despesa', prop: 'particular', categoriaId: 'c-analise', descricao: 'Análise pessoal (fictício)', valor: 400, venc: addDias(hoje(), 6), pagoEm: null });
  D.tarefas.unshift({ id: uid(), demo: true, texto: 'Revisar as fichas de evolução da semana (exemplo)', feito: false });
  salvar('Dados fictícios carregados');
  toast('Dados fictícios carregados.');
};
ACT.removerExemplo = () => {
  if (!confirma('Remover todos os dados fictícios (clientes de exemplo, sessões, pagamentos, documentos e lançamentos)?')) return;
  const ids = new Set(D.clientes.filter(c => c.demo).map(c => c.id));
  D.clientes = D.clientes.filter(c => !c.demo);
  for (const k of ['sessoes', 'series', 'pagamentos', 'documentos', 'anamneses']) D[k] = D[k].filter(x => !ids.has(x.clienteId));
  D.lancamentos = D.lancamentos.filter(l => !l.demo && !ids.has(l.clienteId));
  D.tarefas = D.tarefas.filter(t => !t.demo);
  D.log = D.log.filter(l => !ids.has(l.c));
  salvar('Dados fictícios removidos'); toast('Dados fictícios removidos.');
};

// ------------------------------------------------------------
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
carregarCofre().then(initLock, e => {
  $('.lock-logo').src = MARCA.logoApp;
  $('#lock-form').hidden = $('#lock-restore').hidden = true;
  $('#lock-msg').textContent = 'Não consegui abrir o armazenamento deste navegador. Seus dados não foram alterados. Feche todas as abas do Consultório e abra de novo. Se estiver numa janela anônima, use uma normal.';
  $('#lock-err').textContent = e?.message || '';
});
