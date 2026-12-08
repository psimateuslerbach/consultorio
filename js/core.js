'use strict';
// Núcleo: utilidades, modelo de dados, persistência no cofre e regras de
// negócio (sessões, recorrência, cobrança, pagamentos). Sem DOM aqui.

// ============================================================
// Utilidades
// ============================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const hoje = () => isoOf(new Date());
const addDias = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const addMeses = (iso, n) => {
  const d = parseISO(iso); const dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ult)); return isoOf(d);
};
const mesDe = iso => iso.slice(0, 7);
const ultimoDia = mk => { const [y, m] = mk.split('-').map(Number); return isoOf(new Date(y, m, 0)); };
const addMesKey = (mk, n) => addMeses(mk + '-01', n).slice(0, 7);
const diaSemana = iso => parseISO(iso).getDay();
const inicioSemana = iso => addDias(iso, -((diaSemana(iso) + 6) % 7)); // segunda-feira
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const DIAS_C = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const dataBR = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const dataCurta = iso => { const d = parseISO(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
const dataExtenso = iso => { const d = parseISO(iso); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const nomeMes = mk => { const [y, m] = mk.split('-'); return `${MESES[+m - 1]} ${y}`; };
const hmMin = hm => { const [h, m] = (hm || '0:0').split(':').map(Number); return h * 60 + m; };
const minHm = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
const somaMin = (hm, n) => minHm(hmMin(hm) + n);
const horaTxt = hm => { if (!hm) return ''; const [h, m] = hm.split(':'); return m === '00' ? `${+h}h` : `${+h}h${m}`; };
const num = v => {
  let t = String(v ?? '').replace(/[R$\s]/g, '');
  // "1.200,50" e "1.200" são mil e duzentos; "1200.5" (valor guardado) é decimal
  if (t.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t); return isFinite(n) ? n : 0;
};
const valorCampo = v => (v ? String(Math.round(v * 100) / 100).replace('.', ',') : '');
const normTxt = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const iniciais = nome => (nome || '?').trim().split(/\s+/).filter(Boolean).map(p => p[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
const primeiroNome = nome => (nome || '').trim().split(/\s+/)[0] || '';
const soDigitos = s => String(s || '').replace(/\D/g, '');
const moedaBR = v => { v = isFinite(v) ? v : 0; return (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const idade = iso => { if (!iso) return null; const n = parseISO(iso), t = new Date(); let a = t.getFullYear() - n.getFullYear(); if (t.getMonth() < n.getMonth() || (t.getMonth() === n.getMonth() && t.getDate() < n.getDate())) a--; return a; };
const quandoTxt = iso => {
  if (iso === hoje()) return 'hoje';
  if (iso === addDias(hoje(), 1)) return 'amanhã';
  return `${DIAS[diaSemana(iso)]}, ${dataCurta(iso)}`;
};
const somar = (arr, f) => arr.reduce((t, x) => t + (f ? f(x) : x), 0);

// Valor por extenso (recibos)
function extenso(valor) {
  const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  const ate999 = n => {
    if (!n) return ''; if (n === 100) return 'cem';
    const c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(C[c]);
    if (r) p.push(r < 20 ? U[r] : (r % 10 ? `${DZ[Math.floor(r / 10)]} e ${U[r % 10]}` : DZ[r / 10]));
    return p.join(' e ');
  };
  const inteiro = n => {
    if (!n) return 'zero';
    const mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), r = n % 1000, p = [];
    if (mi) p.push(ate999(mi) + (mi === 1 ? ' milhão' : ' milhões'));
    if (mil) p.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
    if (r) p.push(ate999(r));
    let s = p[0];
    for (let i = 1; i < p.length; i++) s += (i === p.length - 1 && r && (r < 100 || r % 100 === 0) ? ' e ' : ' ') + p[i];
    return s;
  };
  const v = Math.round((valor || 0) * 100);
  const reais = Math.floor(v / 100), cent = v % 100;
  let s = '';
  if (reais) s = inteiro(reais) + (reais % 1e6 === 0 && reais >= 1e6 ? ' de reais' : reais === 1 ? ' real' : ' reais');
  if (cent) s += (s ? ' e ' : '') + ate999(cent) + (cent === 1 ? ' centavo' : ' centavos');
  return s || 'zero real';
}

// ============================================================
// Modelo de dados
// ============================================================
const CAMPOS_SESSAO = [
  { id: 'antes', label: 'Anotações antes da sessão' },
  { id: 'anotacoes', label: 'Anotações' },
  { id: 'queixa', label: 'Queixa do cliente' },
  { id: 'observacao', label: 'Observação' },
  { id: 'sonhos', label: 'Sonhos' },
  { id: 'evolucao', label: 'Ficha de evolução', oficial: true },
];

const GRUPOS_ANAMNESE = { adulto: 'Adulto', crianca: 'Criança', adolescente: 'Adolescente', idoso: 'Idoso' };

function anamnesePadrao() {
  const comum = [
    { secao: 'Procura', perguntas: ['O que motivou a busca por atendimento agora?', 'Quem indicou ou encaminhou?', 'O que espera do trabalho?'] },
    { secao: 'Saúde', perguntas: ['Tratamentos psicológicos ou psiquiátricos anteriores', 'Medicações em uso (nome, dose, quem prescreve)', 'Condições de saúde, internações, cirurgias', 'Uso de álcool e outras substâncias', 'Sono e alimentação'] },
  ];
  return {
    adulto: [...comum,
      { secao: 'Vida atual', perguntas: ['Com quem mora', 'Relações amorosas e parceria', 'Filhos', 'Trabalho ou estudos', 'Rede de amigos e apoio'] },
      { secao: 'História', perguntas: ['Família de origem (pais, irmãos, como era a casa)', 'Infância e adolescência', 'Perdas e acontecimentos marcantes'] },
      { secao: 'Observações', perguntas: ['Outras informações'] }],
    adolescente: [...comum,
      { secao: 'Família', perguntas: ['Composição familiar e com quem mora', 'Guarda e convivência com os responsáveis', 'Como os responsáveis descrevem a situação'] },
      { secao: 'Escola e amigos', perguntas: ['Escola, série e desempenho', 'Amizades, grupos, vida digital', 'Interesses e atividades'] },
      { secao: 'Observações', perguntas: ['Combinados sobre sigilo e participação dos responsáveis', 'Outras informações'] }],
    crianca: [
      { secao: 'Procura', perguntas: ['Quem procurou e por qual motivo', 'Desde quando os responsáveis percebem a questão', 'Indicação da escola ou de outro profissional?'] },
      { secao: 'Desenvolvimento', perguntas: ['Gestação e parto', 'Primeiros anos: fala, andar, controle esfincteriano', 'Saúde, alergias, medicações'] },
      { secao: 'Família e rotina', perguntas: ['Composição familiar e guarda', 'Rotina: sono, alimentação, telas', 'Brincadeiras preferidas'] },
      { secao: 'Escola', perguntas: ['Escola e série', 'Relação com colegas e professores'] },
      { secao: 'Observações', perguntas: ['Outras informações'] }],
    idoso: [...comum,
      { secao: 'Vida atual', perguntas: ['Com quem mora e quem ajuda no dia a dia', 'Autonomia (atividades que faz sozinho)', 'Família e rede de apoio', 'Atividades e interesses'] },
      { secao: 'História', perguntas: ['Trajetória de vida e trabalho', 'Perdas e lutos recentes'] },
      { secao: 'Observações', perguntas: ['Outras informações'] }],
  };
}

// Modelos de documento com marcadores {{...}} (padrão de modelos dinâmicos).
function modelosPadrao() {
  return [
    { id: 'm-recibo', tipo: 'recibo', titulo: 'Recibo', padrao: true,
      corpo: 'Recebi de {{PAGADOR}}, CPF {{CPF_PAGADOR}}, a quantia de {{VALOR_TOTAL}} ({{VALOR_EXTENSO}}), referente às sessões de {{SERVICO}} de {{NOME_CLIENTE}} dos dias {{LISTA_SESSOES}}.\n\nPagamento recebido em {{DATA_PAGAMENTO}}.' },
    { id: 'm-comparecimento', tipo: 'declaracao', titulo: 'Declaração de comparecimento', padrao: true,
      corpo: 'Declaro, para os devidos fins, que {{NOME_CLIENTE}}, CPF {{CPF_CLIENTE}}, esteve em atendimento psicológico comigo no dia {{DATA_SESSAO}}, das {{HORA_INICIO}} às {{HORA_FIM}}, na modalidade {{MODALIDADE}}.' },
    { id: 'm-acompanhamento', tipo: 'declaracao', titulo: 'Declaração de acompanhamento', padrao: true,
      corpo: 'Declaro, para os devidos fins, que {{NOME_CLIENTE}}, CPF {{CPF_CLIENTE}}, está em acompanhamento psicológico comigo desde {{INICIO_ATENDIMENTO}}, com sessões na modalidade {{MODALIDADE}}.' },
    { id: 'm-branco', tipo: 'outros', titulo: 'Documento em branco', padrao: true, corpo: '' },
  ];
}

const TIPOS_SUGERIDOS = ['Aulas', 'Palestras', 'Cursos', 'Supervisão', 'Grupos de estudo', 'Consultoria', 'Convênio', 'Pesquisa', 'Plantão', 'Textos e publicações'];
const SERVICOS_SUGERIDOS = ['Psicanálise', 'Psicoterapia individual', 'Psicoterapia de casal', 'Psicoterapia familiar', 'Psicoterapia de grupo', 'Atendimento de crianças', 'Atendimento de adolescentes', 'Orientação parental', 'Orientação profissional', 'Avaliação psicológica', 'Entrevista inicial', 'Supervisão clínica'];
// `recibo`: como o serviço aparece em "sessões de ..." nos recibos
const servicoNovo = nome => ({ id: uid(), nome, recibo: nome.toLowerCase(), valor: 0, duracao: D.config.agenda.duracao || 50, padrao: false, campos: [...(servicoPadrao()?.campos || ['antes', 'anotacoes', 'evolucao'])] });

const TIPOS_DOC = { comprovante: 'Comprovante de atendimento', termo: 'Termo de consentimento', recibo: 'Recibo', irpf: 'Recibo anual (IRPF)', declaracao: 'Declaração', contrato: 'Contrato', anamnese: 'Anamnese', prontuario: 'Prontuário', relatorio: 'Relatório psicológico', laudo: 'Laudo', parecer: 'Parecer', outros: 'Outros' };

function dadosPadrao() {
  return {
    v: 1,
    perfil: { nome: '', titulo: MARCA.titulo || '', abordagem: MARCA.abordagem || '', cpf: '', crp: '', telefone: '', email: '', cidade: MARCA.cidade || '', uf: MARCA.uf || '', endereco: '', logo: '', corDoc: 'petroleo' },
    config: {
      agenda: { intervalo: 50, inicio: '08:00', fim: '20:00', duracao: 50, ocultarFds: true },
      servicos: [{ id: 'psicanalise', nome: MARCA.servico || 'Psicoterapia', recibo: 'psicoterapia', valor: 0, duracao: 50, padrao: true, campos: ['antes', 'anotacoes', 'sonhos', 'evolucao'] }],
      formas: [
        { id: 'pix', nome: 'Pix', dias: 0 }, { id: 'transferencia', nome: 'Transferência', dias: 0 },
        { id: 'dinheiro', nome: 'Dinheiro', dias: 0 }, { id: 'debito', nome: 'Cartão de débito', dias: 1 },
        { id: 'credito', nome: 'Cartão de crédito', dias: 30 },
      ],
      categorias: [
        { id: 'c-sessoes', nome: 'Sessões', tipo: 'receita' }, { id: 'c-mensal', nome: 'Mensalidades', tipo: 'receita' },
        { id: 'c-outras-rec', nome: 'Outras receitas', tipo: 'receita' },
        { id: 'c-aluguel', nome: 'Aluguel de sala', tipo: 'fixa' }, { id: 'c-crp', nome: 'Conselho (CRP)', tipo: 'fixa' },
        { id: 'c-contab', nome: 'Contabilidade', tipo: 'fixa' }, { id: 'c-internet', nome: 'Internet e telefone', tipo: 'fixa' },
        { id: 'c-supervisao', nome: 'Supervisão', tipo: 'variavel' }, { id: 'c-analise', nome: 'Análise pessoal', tipo: 'variavel' },
        { id: 'c-formacao', nome: 'Formação e cursos', tipo: 'variavel' }, { id: 'c-material', nome: 'Material', tipo: 'variavel' },
        { id: 'c-impostos', nome: 'Impostos', tipo: 'imposto' }, { id: 'c-outras-desp', nome: 'Outras despesas', tipo: 'variavel' },
      ],
      tipos: [{ id: 'clinica', nome: 'Clínica' }, { id: 'particular', nome: 'Particular' }],
      lembrete: 'Olá, {nome}! Passando para lembrar da nossa sessão {quando}, às {hora}. Até lá.',
      modelos: modelosPadrao(),
      anamnese: anamnesePadrao(),
      autoLock: 15,
      privado: false,
    },
    clientes: [], anamneses: [], sessoes: [], series: [], eventos: [],
    pagamentos: [], lancamentos: [], documentos: [], tarefas: [], log: [],
  };
}

function migrar(d) {
  const p = dadosPadrao();
  for (const k in p) if (!(k in d)) d[k] = p[k];
  for (const k in p.perfil) if (!(k in d.perfil)) d.perfil[k] = p.perfil[k];
  // Serviços ganharam o nome que sai no recibo. O que já existia continua saindo como "psicoterapia"
  d.config?.servicos?.forEach(s => { if (!s.recibo) s.recibo = s.id === 'psicanalise' ? 'psicoterapia' : s.nome.toLowerCase(); });
  d.config?.modelos?.forEach(m => { if (m.id === 'm-recibo') m.corpo = m.corpo.replace(/referente (às|a) sessões de psicoterapia de \{\{NOME_CLIENTE\}\} (dos dias|realizadas em)/, 'referente às sessões de {{SERVICO}} de {{NOME_CLIENTE}} dos dias'); });
  for (const k in p.config) if (!(k in d.config)) d.config[k] = p.config[k];
  for (const k in p.config.agenda) if (!(k in d.config.agenda)) d.config.agenda[k] = p.config.agenda[k];
  return d;
}

function clienteNovo(extra = {}) {
  const serv = servicoPadrao();
  return {
    id: uid(), criadoEm: new Date().toISOString(), status: 'ativo', inicio: '',
    nome: '', nomeSocial: '', email: '', celular: '', telefone: '', cpf: '', rg: '', nascimento: '', genero: '', obs: '',
    grupo: 'adulto', servicoId: serv ? serv.id : '', modalidade: 'presencial',
    plano: { tipo: 'sessao', valor: serv ? serv.valor : 0, vencimento: 'dia', diaVenc: 10, forma: 'pix' },
    endereco: { cep: '', cidade: '', uf: '', logradouro: '', numero: '', bairro: '', complemento: '' },
    adicionais: { naturalidade: '', escolaridade: '', profissao: '', contatoNome: '', contatoParentesco: '', contatoTelefone: '', origem: '', encaminhadoPor: '', tags: [], cor: CORES_CLIENTE[Math.floor(Math.random() * CORES_CLIENTE.length)] },
    responsavel: { ativo: false, nome: '', cpf: '', celular: '', email: '', parentesco: '', cobranca: true, lembretes: true, outro: { nome: '', cpf: '', parentesco: '' } },
    campoFixo: '', acomp: { demanda: '', objetivos: '', diagnostico: '', encerramento: '' },
    ...extra,
  };
}
const CORES_CLIENTE = ['#0E4C63', '#629ADD', '#D9A56B', '#5D8740', '#D54E39', '#894924', '#7A5BA6', '#2A8C8C', '#BD8A32', '#C25B8A'];
const STATUS_CLIENTE = { ativo: 'Ativo', espera: 'Lista de espera', alta: 'Alta', desativado: 'Desativado', desistente: 'Desistente' };

// ============================================================
// Estado + persistência
// ============================================================
let D = null;      // dados abertos
let KEY = null;    // chave AES derivada da senha (só em memória)
let salvando = Promise.resolve();

let naFila = null;          // gravação que ainda não começou: pedidos seguidos viram um só
let falhaAoSalvar = false;
function persistir() {
  const snap = D, key = KEY;
  if (!snap || !key || (naFila && naFila.snap === snap && naFila.key === key)) return;
  const pedido = naFila = { snap, key };
  salvando = salvando.then(() => { if (naFila === pedido) naFila = null; return salvarCofre(key, snap); })
    .then(() => { falhaAoSalvar = false; }, e => { const primeira = !falhaAoSalvar; falhaAoSalvar = true; if (primeira) avisarFalha(e); });
}
// Os dados continuam abertos na memória: dá para salvar uma cópia antes de fechar
function avisarFalha(e) {
  abrirFolha(() => ({
    title: 'As últimas alterações não foram salvas',
    body: `<p>O navegador recusou a gravação${e?.name === 'QuotaExceededError' ? ' por falta de espaço no aparelho' : ''}.</p><p class="small"><b>Não feche nem recarregue esta página.</b> Baixe um backup agora: ele inclui tudo o que está aberto. Depois libere espaço no aparelho e tente de novo.</p>`,
    foot: '<button class="btn" data-act="tentarSalvar">Tentar de novo</button><button class="btn btn-primary" data-act="exportarBackup">⬇ Baixar backup</button>',
  }));
}
function registrar(acao, clienteId) {
  D.log.unshift({ t: new Date().toISOString(), a: acao, c: clienteId || null });
  if (D.log.length > 500) D.log.length = 500;
}
// Grava, registra na trilha e redesenha a tela atual.
function salvar(acao, clienteId) {
  if (acao) registrar(acao, clienteId);
  gerarAutomaticos();
  persistir();
  render();
}

// ============================================================
// Consultas
// ============================================================
const cliente = id => D.clientes.find(c => c.id === id);
const sessao = id => D.sessoes.find(s => s.id === id);
const servico = id => D.config.servicos.find(s => s.id === id);
const servicoPadrao = () => (D ? D.config.servicos.find(s => s.padrao) || D.config.servicos[0] : null);
const tipoFin = id => D.config.tipos.find(t => t.id === id);
const nomeTipo = id => tipoFin(id)?.nome || 'Clínica';
// Tipo da receita: o da própria sessão; senão, o do plano do cliente
const tipoSessao = s => s.prop || cliente(s.clienteId)?.plano.prop || 'clinica';
const juntarE = arr => (arr.length < 2 ? arr.join('') : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1]);
// "psicoterapia", "avaliação psicológica e supervisão clínica"... conforme as sessões
const servicosTxt = sessoes => juntarE([...new Set(sessoes.map(s => servico(s.servicoId)?.recibo).filter(Boolean))]) || 'psicoterapia';
const forma = id => D.config.formas.find(f => f.id === id);
const categoria = id => D.config.categorias.find(c => c.id === id);
const pagamento = id => D.pagamentos.find(p => p.id === id);
const nomeCliente = c => (c ? (c.nomeSocial || c.nome) : '—');
const sessoesDo = cid => D.sessoes.filter(s => s.clienteId === cid).sort(ordSessao);
const ordSessao = (a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio);
const sessoesNoDia = iso => D.sessoes.filter(s => s.data === iso).sort(ordSessao);
const eventosNoDia = iso => D.eventos.filter(e => e.data === iso).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || ''));

const SIT = {
  agendado: { l: 'Agendado', b: 'info' },
  confirmado: { l: 'Confirmado', b: 'info' },
  presente: { l: 'Paciente presente', c: 'Presente', b: 'ok' },
  ausente: { l: 'Paciente ausente', c: 'Ausente', b: 'warn' },
  cancelou_cliente: { l: 'Paciente cancelou', c: 'Cancelou', b: '' },
  cancelou_prof: { l: 'Profissional cancelou', c: 'Desmarquei', b: '' },
};
const sitCurta = s => SIT[s.situacao].c || SIT[s.situacao].l;
const realizada = s => s.situacao === 'presente';
const cancelada = s => s.situacao === 'cancelou_cliente' || s.situacao === 'cancelou_prof';
const aguardando = s => s.situacao === 'agendado' || s.situacao === 'confirmado';
const semPontuacao = s => aguardando(s) && s.data < hoje();

// Regra de cobrança: sessão com valor vira valor a receber (mensalista e
// isento nascem com valor 0; trocar o plano depois não mexe no passado);
// falta/cancelamento do paciente só se o profissional escolheu cobrar;
// cancelamento do profissional nunca.
function cobravel(s) {
  if (!(s.valor > 0)) return false;
  if (s.pagamentoId) return true;
  if (s.situacao === 'cancelou_prof') return false;
  if (s.situacao === 'ausente' || s.situacao === 'cancelou_cliente') return !!s.cobrar;
  return true;
}
const VENCIMENTOS = [['dia', 'No dia da sessão'], ['antes', 'Um dia antes da sessão'], ['depois', 'Um dia depois da sessão'], ['fimMes', 'No fim do mês']];
// Mensalista: dia 1 a 28 ou 'fim' (último dia, seja 28, 29, 30 ou 31)
const vencMensalidade = (plano, mk) => (plano.diaVenc === 'fim' ? ultimoDia(mk) : `${mk}-${pad(Math.min(28, Math.max(1, +plano.diaVenc || 10)))}`);
function vencimento(s) {
  const c = cliente(s.clienteId);
  const v = c ? c.plano.vencimento : 'dia';
  if (v === 'fimMes') return ultimoDia(mesDe(s.data));
  return v === 'antes' ? addDias(s.data, -1) : v === 'depois' ? addDias(s.data, 1) : s.data;
}
const sessaoPaga = s => !!s.pagamentoId;
const emAtraso = s => cobravel(s) && !sessaoPaga(s) && vencimento(s) < hoje();

// ============================================================
// Recorrência (gera sessões aos poucos, como séries abertas)
// ============================================================
const HORIZONTE_DIAS = 7 * 12;
const proximaData = (freq, iso) => (freq === 'semanal' ? addDias(iso, 7) : freq === 'quinzenal' ? addDias(iso, 14) : addMeses(iso, 1));

function novaSessao(dados) {
  return {
    id: uid(), clienteId: '', serieId: null, data: hoje(), inicio: '08:00', fim: '08:50',
    modalidade: 'presencial', servicoId: servicoPadrao()?.id || '', valor: 0,
    situacao: 'agendado', cobrar: null, motivo: '', pagamentoId: null, lembrete: null, campos: {},
    ...dados,
  };
}

function gerarSeries() {
  const limite = addDias(hoje(), HORIZONTE_DIAS);
  for (const sr of D.series) {
    if (sr.encerrada) continue;
    const c = cliente(sr.clienteId);
    if (!c || c.status !== 'ativo') continue;
    let data = sr.proxima;
    while (data <= limite) {
      if (sr.termino.tipo === 'apos' && sr.geradas >= sr.termino.n) { sr.encerrada = true; break; }
      if (sr.termino.tipo === 'data' && sr.termino.data && data > sr.termino.data) { sr.encerrada = true; break; }
      if (!D.sessoes.some(s => s.serieId === sr.id && s.data === data)) {
        D.sessoes.push(novaSessao({ clienteId: sr.clienteId, serieId: sr.id, data, inicio: sr.inicio, fim: sr.fim, modalidade: sr.modalidade, servicoId: sr.servicoId, valor: sr.valor }));
      }
      sr.geradas++;
      data = proximaData(sr.freq, data);
    }
    sr.proxima = data;
  }
}

// Encerra a série a partir de uma data: some com as sessões futuras ainda
// não atendidas, não pagas e sem anotação.
function encerrarSerie(serieId, aPartirDe) {
  const sr = D.series.find(x => x.id === serieId);
  if (!sr) return 0;
  sr.encerrada = true;
  sr.termino = { tipo: 'data', data: addDias(aPartirDe, -1) };
  const antes = D.sessoes.length;
  D.sessoes = D.sessoes.filter(s => !(s.serieId === serieId && s.data >= aPartirDe && aguardando(s) && !s.pagamentoId && !temAnotacao(s)));
  return antes - D.sessoes.length;
}
const horarioTxt = s => (s.semHorario || !s.inicio ? 'horário não registrado' : `${s.inicio} às ${s.fim}`);
const temAnotacao = s => Object.values(s.campos || {}).some(v => v && String(v).trim());

// Pacote mensal: um valor por mês, que cobre as sessões dele. Vale para cada mês
// com sessão, incluindo os próximos (previsão), e para o mês atual do cliente ativo.
const chavePacote = (cid, mk) => `mens:${cid}:${mk}`;
const mesPacote = l => l.chave.slice(-7);
const sessoesDoPacote = (cid, mk) => D.sessoes.filter(s => s.clienteId === cid && !cancelada(s) && !(s.valor > 0) && mesDe(s.data) === mk).sort(ordSessao);
const pacoteDaSessao = s => D.lancamentos.find(l => l.chave === chavePacote(s.clienteId, mesDe(s.data)) && !l.cancelado);
function gerarMensalidades() {
  const mkAtual = mesDe(hoje()), querem = new Map();
  for (const c of D.clientes) {
    if (c.plano.tipo !== 'mensal' || !(c.plano.valor > 0)) continue;
    const meses = new Set(D.sessoes.filter(s => s.clienteId === c.id && !cancelada(s) && (c.status === 'ativo' || mesDe(s.data) <= mkAtual)).map(s => mesDe(s.data)));
    if (c.status === 'ativo') meses.add(mkAtual);
    for (const mk of meses) {
      // Só a partir do mês em que entrou no pacote, e nunca por cima do histórico importado
      if (c.plano.desde && mk < c.plano.desde) continue;
      if (D.lancamentos.some(l => l.clienteId === c.id && l.importado === 'financas' && mesDe(l.venc) === mk)) continue;
      querem.set(chavePacote(c.id, mk), [c, mk]);
    }
  }
  // Previsão dos próximos meses: some se o cliente saiu do pacote ou ficou sem sessão no mês,
  // e acompanha o plano, menos onde o valor foi alterado à mão. O que já foi pago não muda
  const previsto = l => l.auto && !l.pagoEm && !l.cancelado && mesPacote(l) > mkAtual;
  D.lancamentos = D.lancamentos.filter(l => !previsto(l) || querem.has(l.chave));
  for (const l of D.lancamentos) if (previsto(l) && !l.manual) { const [c, mk] = querem.get(l.chave); Object.assign(l, { valor: c.plano.valor, venc: vencMensalidade(c.plano, mk), prop: c.plano.prop || 'clinica' }); }
  const existem = new Set(D.lancamentos.map(l => l.chave));
  for (const [chave, [c, mk]] of querem) if (!existem.has(chave)) D.lancamentos.push({ id: uid(), chave, tipo: 'receita', prop: c.plano.prop || 'clinica', categoriaId: 'c-mensal', descricao: `Pacote de ${nomeMes(mk)}`, valor: c.plano.valor, venc: vencMensalidade(c.plano, mk), pagoEm: null, clienteId: c.id, auto: true });
}

function gerarAutomaticos() { if (!D) return; gerarSeries(); gerarMensalidades(); }

// ============================================================
// Receitas, despesas, pagamentos
// ============================================================
// Item financeiro unificado (sessão cobrável ou lançamento)
function itensReceita() {
  const sess = D.sessoes.filter(cobravel).map(s => ({
    k: 'sessao', id: s.id, clienteId: s.clienteId, valor: s.valor, venc: vencimento(s), data: s.data,
    pagoEm: s.pagamentoId ? pagamento(s.pagamentoId)?.data : null, desc: `Sessão ${dataBR(s.data)}`, prop: tipoSessao(s), ref: s,
  }));
  const lanc = D.lancamentos.filter(l => l.tipo === 'receita' && !l.cancelado).map(l => ({
    k: 'lanc', id: l.id, clienteId: l.clienteId, valor: l.valor, venc: l.venc, data: l.venc,
    pagoEm: l.pagoEm, desc: l.descricao || categoria(l.categoriaId)?.nome || 'Receita', prop: l.prop || 'clinica', ref: l,
  }));
  return [...sess, ...lanc];
}
// Critério das listas mensais: pagas no período OU não pagas com vencimento no período
const noPeriodo = (it, mk) => (it.pagoEm ? mesDe(it.pagoEm) === mk : mesDe(it.venc) === mk);
const despesas = () => D.lancamentos.filter(l => l.tipo === 'despesa');

function abertosDoCliente(cid) {
  return itensReceita().filter(it => it.clienteId === cid && !it.pagoEm).sort((a, b) => a.venc.localeCompare(b.venc));
}

// Registra um pagamento (baixa manual) de sessões e/ou lançamentos.
function registrarPagamento({ clienteId, sessaoIds = [], lancIds = [], data, formaId, recibo, obs, isento }) {
  const pg = { id: uid(), clienteId, data, formaId, recibo: isento ? 'nenhum' : recibo, rs: recibo === 'rs' ? 'pendente' : null, obs: obs || '', isento: !!isento, sessaoIds, lancIds, valor: 0, reciboDocId: null, criadoEm: new Date().toISOString() };
  for (const id of sessaoIds) { const s = sessao(id); if (!s) continue; if (isento) s.valor = 0; s.pagamentoId = pg.id; pg.valor += s.valor; }
  for (const id of lancIds) { const l = D.lancamentos.find(x => x.id === id); if (!l) continue; if (isento) l.valor = 0; l.pagoEm = data; l.pagamentoId = pg.id; pg.valor += l.valor; }
  D.pagamentos.push(pg);
  return pg;
}
function desfazerPagamento(pgId) {
  const pg = pagamento(pgId); if (!pg) return;
  D.sessoes.forEach(s => { if (s.pagamentoId === pgId) s.pagamentoId = null; });
  D.lancamentos.forEach(l => { if (l.pagamentoId === pgId) { l.pagamentoId = null; l.pagoEm = null; } });
  D.pagamentos = D.pagamentos.filter(p => p.id !== pgId);
}

// Fluxo de caixa: regime de caixa soma o prazo de recebimento da forma.
function fluxoAno(ano, modo) {
  const meses = Array.from({ length: 12 }, (_, i) => ({ mk: `${ano}-${pad(i + 1)}`, recebidas: 0, receber: 0, pagas: 0, pagar: 0 }));
  const idx = mk => meses.findIndex(m => m.mk === mk);
  for (const it of itensReceita()) {
    let mk, pago = !!it.pagoEm;
    if (modo === 'competencia') mk = mesDe(it.data);
    else {
      const pg = it.k === 'sessao' ? pagamento(it.ref.pagamentoId) : (it.ref.pagamentoId ? pagamento(it.ref.pagamentoId) : null);
      const dias = pg ? (forma(pg.formaId)?.dias || 0) : 0;
      mk = mesDe(addDias(it.pagoEm || it.venc, dias));
    }
    const i = idx(mk); if (i < 0) continue;
    if (pago) meses[i].recebidas += it.valor; else meses[i].receber += it.valor;
  }
  for (const l of despesas()) {
    const mk = mesDe(modo === 'competencia' ? l.venc : (l.pagoEm || l.venc));
    const i = idx(mk); if (i < 0) continue;
    if (l.pagoEm) meses[i].pagas += l.valor; else meses[i].pagar += l.valor;
  }
  return meses;
}

// Pagador (para recibos/Receita Saúde): o responsável, se marcado para cobrança
function pagadorDe(c) {
  if (c.responsavel.ativo && c.responsavel.cobranca && c.responsavel.nome) return { nome: c.responsavel.nome, cpf: c.responsavel.cpf };
  return { nome: c.nome, cpf: c.cpf };
}
