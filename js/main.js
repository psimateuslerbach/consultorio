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
  $('#lock-pass2').hidden = existe;
  $('#lock-pass2').required = !existe;
  $('#lock-btn').textContent = existe ? 'Entrar' : 'Criar cofre';
  $('#lock-err').textContent = cryptoDisponivel() ? '' : 'Este navegador bloqueou a criptografia. Abra pelo atalho "Abrir Consultório" (endereço localhost).';
  $('#lock-pass').value = ''; $('#lock-pass2').value = '';
  setTimeout(() => $('#lock-pass').focus(), 50);
}

$('#lock-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const s1 = $('#lock-pass').value, s2 = $('#lock-pass2').value;
  const btn = $('#lock-btn'); btn.disabled = true;
  try {
    if (vaultExists()) {
      const { key, dados } = await desbloquearCofre(s1);
      KEY = key; D = migrar(dados);
      registrar('Entrou no sistema');
    } else {
      if (s1.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
      if (s1 !== s2) throw new Error('As senhas não são iguais.');
      D = dadosPadrao();
      KEY = await criarCofre(s1, D);
      registrar('Cofre criado');
    }
    abrirApp();
  } catch (e) {
    $('#lock-err').textContent = e.message && !/decrypt|operation/i.test(e.message) ? e.message : 'Senha incorreta.';
  } finally { btn.disabled = false; }
});
$('#lock-restore').addEventListener('click', () => escolherBackup(false));

function abrirApp() {
  $('#lock').hidden = true; $('#app').hidden = false;
  gerarAutomaticos(); persistir();
  marcarAtividade();
  navigator.storage?.persist?.().catch(() => {}); // pede ao navegador para não descartar o cofre
  go('painel');
}
function trancar() {
  D = null; KEY = null;
  PILHA.length = 0; desenharFolha(); fecharDoc();
  $('#main').innerHTML = ''; $('#busca').value = '';
  $('#app').hidden = true; $('#lock').hidden = false;
  initLock();
}
function salvarETrancar() { concluirAutosave(); return salvando.then(trancar); }
ACT.trancar = salvarETrancar;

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
      writeVaultRecord({ salt: rec.salt, iv: rec.iv, ciphertext: rec.ciphertext, v: 1 });
      if (dentroDoApp) trancar(); else initLock();
      $('#lock-err').textContent = '';
      $('#lock-msg').textContent = 'Backup restaurado. Entre com a senha do backup.';
    } catch { toast('Arquivo de backup inválido.'); }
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
  for (let i = -1; i < 3; i++) { const venc = addMesKey(mk, i) + '-05'; D.lancamentos.push({ id: uid(), demo: true, tipo: 'despesa', prop: 'clinica', categoriaId: 'c-aluguel', descricao: 'Aluguel da sala (fictício)', valor: 900, venc, pagoEm: venc < hoje() ? venc : null }); }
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
initLock();
