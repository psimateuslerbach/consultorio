'use strict';
// Aba Documentos: gerar documento (cliente, tipo, cor, campos e prévia ao vivo)
// e documentos salvos de todos os clientes. Mesmo fluxo do app Documentos, com
// os campos já preenchidos pelo cadastro e pela agenda.

let GER = null; // formulário em andamento
const novoGerar = (clienteId = '', tipo = 'recibo') => ({ clienteId, tipo, campos: {}, cor: corDoc() });
const CORES_AMOSTRA = { petroleo: '#0c4e68', azul: '#629add', preto: '#353535', areia: '#f4d2ab', verde: '#c7d37d', branco: '#ffffff' };
const TIPO_SALVO = { recibo: 'recibo', declaracao: 'declaracao', comprovante: 'comprovante', termo: 'termo', contrato: 'contrato' };

// Cadastro do Consultório no formato que os modelos esperam
function clienteParaModelo(c) {
  const r = c.responsavel, anos = idade(c.nascimento);
  const series = D.series.filter(s => s.clienteId === c.id && !s.encerrada);
  const freq = series.length > 1 && series.every(s => s.freq === 'semanal') ? `de ${series.length} vezes por semana` : series[0]?.freq || 'semanal';
  const sv = servico(c.servicoId) || servicoPadrao(), mensal = c.plano.tipo === 'mensal';
  const ultima = sessoesDo(c.id).filter(realizada).pop();
  return {
    nome: c.nome, cpf: c.cpf, dataNascimento: c.nascimento, dataInicio: c.inicio, modalidade: c.modalidade,
    isMenor: anos != null ? anos < 18 : r.ativo || ['crianca', 'adolescente'].includes(c.grupo),
    responsaveis: r.ativo ? [r, r.outro || {}].map(x => ({ nome: x.nome || '', cpf: x.cpf || '', parentesco: x.parentesco || '' })) : [],
    pagaResponsavel: r.ativo && r.cobranca,
    frequencia: freq, duracaoSessao: `até ${sv.duracao || D.config.agenda.duracao} minutos`, servico: sv.recibo === 'psicoterapia' ? 'psicoterapia individual' : sv.recibo,
    valorSessao: c.plano.tipo === 'sessao' && c.plano.valor > 0 ? c.plano.valor : '',
    estruturaPagamento: mensal ? 'mensalidade' : 'mensal', valorMensal: mensal ? c.plano.valor : '',
    vencMensal: c.plano.diaVenc === 'fim' ? 'no último dia de cada mês' : `no dia ${c.plano.diaVenc} de cada mês`,
    condicaoPagamento: c.plano.vencimento === 'fimMes' ? 'fim_mes' : c.plano.vencimento === 'dia' ? 'sessao' : '',
    encerrado: c.status === 'alta' || c.status === 'desativado' || c.status === 'desistente', dataFim: ultima?.data || '',
  };
}
const pagasNoMes = (cid, mk) => sessoesDo(cid).filter(s => s.pagamentoId && s.valor > 0 && mesDe(s.data) === mk);
const mesesPagos = cid => [...new Set(sessoesDo(cid).filter(s => s.pagamentoId && s.valor > 0).map(s => mesDe(s.data)))].reverse().slice(0, 4);
// O recibo multiplica valor x sessões: se os valores variam, usa a média para o total bater
function usarSessoesDoMes(mk) {
  const ss = pagasNoMes(GER.clienteId, mk); if (!ss.length) return;
  GER.campos.datas = ss.map(s => s.data);
  GER.campos.valorSessao = Math.round(somar(ss, s => s.valor) / ss.length * 1e6) / 1e6;
  GER.campos.servico = (t => (t === 'psicoterapia' ? 'psicoterapia individual' : t))(servicosTxt(ss));
}
function preencherGerar() {
  const c = cliente(GER.clienteId), def = TIPOS_DOCUMENTO[GER.tipo]; if (!c) return;
  const m = clienteParaModelo(c);
  if (def.somenteMenores && !m.isMenor) { GER.tipo = 'recibo'; GER.campos = {}; preencherGerar(); return; }
  if (Object.keys(GER.campos).length) return;
  for (const k of def.campos) {
    const doCadastro = k.fonte === 'paciente' || ['encerrado', 'dataFim'].includes(k.id) ? m[k.id] : undefined;
    const padrao = typeof k.default === 'function' ? k.default() : k.default;
    GER.campos[k.id] = doCadastro !== undefined && doCadastro !== '' ? doCadastro : Array.isArray(padrao) ? [...padrao] : padrao;
  }
  if (GER.tipo === 'recibo') { const mk = mesesPagos(c.id)[0]; if (mk) usarSessoesDoMes(mk); }
  if (GER.tipo === 'declaracao') { const s = sessoesDo(c.id).filter(realizada).pop(); if (s) Object.assign(GER.campos, { data: s.data, horaInicio: s.inicio, horaFim: s.fim, modalidade: s.modalidade }); }
}

VIEWS.documentos = p => {
  const aba = p.aba || 'gerar';
  const nav = subnav([['gerar', 'Gerar documento'], ['salvos', `Documentos salvos (${D.documentos.length})`]], aba, 'abaDocs');
  return pageHead('Documentos') + nav + (aba === 'salvos' ? docsSalvos(p) : docsGerar());
};
ACT.abaDocs = el => go('documentos', { aba: el.dataset.k });
ACT.gerarPara = el => { GER = novoGerar(el.dataset.c); go('documentos', {}); };

function docsGerar() {
  GER ||= novoGerar();
  if (GER.clienteId && !cliente(GER.clienteId)) GER = novoGerar();
  if (!D.clientes.length) return `<div class="card">${vazio('Cadastre um cliente primeiro.', 'Os documentos usam os dados do cadastro.')}<div style="text-align:center"><button class="btn btn-primary" ${rotaAttr('cliente', { id: 'novo' })}>+ Adicionar cliente</button></div></div>`;
  preencherGerar();
  const c = cliente(GER.clienteId), menor = c && clienteParaModelo(c).isMenor;
  return `<div class="gerar-layout"><form class="card" data-submit="salvarGerado">
    ${campo('Paciente', `<select data-change="gerCliente">${opt('', 'Selecione…', GER.clienteId)}${optsClientes(GER.clienteId, () => true)}</select>`)}
    <p class="rotulo">Documento</p><div class="picker-row">${Object.entries(TIPOS_DOCUMENTO).map(([k, d]) => `<button type="button" class="${k === GER.tipo ? 'on' : ''}" data-act="gerTipo" data-k="${k}"${d.somenteMenores && !menor ? ' disabled title="Só para pacientes menores de idade"' : ''}>${esc(d.label)}</button>`).join('')}</div>
    <p class="rotulo">Cor</p><div class="picker-row cor-row">${CORES_DOC.map(([k, l]) => `<button type="button" class="${k === GER.cor ? 'on' : ''}" data-act="gerCor" data-k="${k}"><span class="swatch" style="background:${CORES_AMOSTRA[k]}"></span>${esc(l)}</button>`).join('')}</div>
    ${c ? `<div id="ger-campos">${camposGerar()}</div>${GER.tipo === 'recibo' ? '<p class="tiny">Este recibo não dá baixa no pagamento. Para registrar o recebimento, use "Pagar" na ficha do paciente.</p>' : ''}
    <div class="sheet-foot"><button type="button" class="btn" data-act="gerLimpar">Recomeçar</button><button class="btn btn-primary">Salvar e abrir para imprimir</button></div>` : '<p class="small muted" style="margin-bottom:0">Escolha o paciente para preencher e ver o documento.</p>'}
  </form><div class="previa" id="previa">${c ? '<div class="doc-page"></div>' : ''}</div></div>`;
}

const visivelGerar = k => !k.dependeDe || (k.dependeValor !== undefined ? GER.campos[k.dependeDe] === k.dependeValor : !!GER.campos[k.dependeDe]);
function camposGerar() {
  return TIPOS_DOCUMENTO[GER.tipo].campos.map(k => {
    const v = GER.campos[k.id] ?? '', at = `data-change="gerCampo" data-live data-k="${k.id}"`;
    let html;
    if (k.tipo === 'checkbox') html = `<label class="cb"><input type="checkbox" ${at}${v ? ' checked' : ''}><span>${esc(k.label)}</span></label>`;
    else if (k.tipo === 'lista-data') {
      const meses = mesesPagos(GER.clienteId);
      html = `<p class="rotulo">${esc(k.label)}</p>${meses.length ? `<div class="chips" style="margin-top:6px">${meses.map(mk => `<button type="button" class="chip" data-act="gerMes" data-mk="${mk}">Pagas de ${esc(nomeMes(mk))}</button>`).join('')}</div>` : ''}
        ${v.map((x, i) => `<div class="data-row"><input type="date" value="${esc(x)}" data-change="gerData" data-live data-i="${i}" aria-label="Data da sessão ${i + 1}">${v.length > 1 ? `<button type="button" class="round" data-act="gerTirarData" data-i="${i}" aria-label="Tirar data">✕</button>` : ''}</div>`).join('')}
        <button type="button" class="btn btn-sm" style="margin-top:8px" data-act="gerMaisData">+ Adicionar sessão</button>`;
    } else {
      const inner = k.tipo === 'textarea' ? `<textarea ${at}>${esc(v)}</textarea>`
        : k.tipo === 'modalidade' ? `<select ${at}>${opts([['presencial', 'Presencial'], ['online', 'Online (telepsicologia)']], v)}</select>`
          : k.tipo === 'select' ? `<select ${at}>${opts(k.opcoes, v)}</select>`
            : `<input type="${k.tipo}" value="${esc(v)}" ${k.tipo === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} ${at}>`;
      html = campo(k.label, inner);
    }
    return `<div data-campo-ger="${k.id}"${visivelGerar(k) ? '' : ' hidden'}>${html}</div>`;
  }).join('');
}
const conteudoGerado = () => {
  const def = TIPOS_DOCUMENTO[GER.tipo];
  return { shell: def.shell, cor: GER.cor, ...def.montar(clienteParaModelo(cliente(GER.clienteId)), D.perfil, GER.campos) };
};
// A folha tem largura fixa de A4: encolhe para caber na coluna
function montarPrevia() {
  const cx = $('#previa'), pg = cx?.querySelector('.doc-page'); if (!pg || !GER?.clienteId) return;
  renderDocPage(pg, conteudoGerado());
  pg.style.transform = 'none';
  const k = Math.min(1, cx.clientWidth / pg.offsetWidth);
  pg.style.transform = `scale(${k})`; cx.style.height = `${Math.ceil(pg.offsetHeight * k)}px`;
}
window.addEventListener('resize', () => { if (D && ROTA.r === 'documentos') montarPrevia(); });
const redesenharCampos = () => { $('#ger-campos').innerHTML = camposGerar(); montarPrevia(); };

CHANGE.gerCliente = el => { GER.clienteId = el.value; GER.campos = {}; render(); };
ACT.gerTipo = el => { GER.tipo = el.dataset.k; GER.campos = {}; render(); };
ACT.gerCor = el => { GER.cor = el.dataset.k; render(); };
ACT.gerLimpar = () => { GER.campos = {}; render(); };
CHANGE.gerCampo = el => {
  GER.campos[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value;
  TIPOS_DOCUMENTO[GER.tipo].campos.forEach(k => { if (k.dependeDe) $(`[data-campo-ger="${k.id}"]`).hidden = !visivelGerar(k); });
  montarPrevia();
};
CHANGE.gerData = el => { GER.campos.datas[+el.dataset.i] = el.value; montarPrevia(); };
ACT.gerMaisData = () => { GER.campos.datas.push(''); redesenharCampos(); };
ACT.gerTirarData = el => { GER.campos.datas.splice(+el.dataset.i, 1); redesenharCampos(); };
ACT.gerMes = el => { usarSessoesDoMes(el.dataset.mk); redesenharCampos(); };

SUBMIT.salvarGerado = () => {
  const c = cliente(GER.clienteId); if (!c) { toast('Escolha o paciente.'); return; }
  if (GER.tipo === 'recibo' && (!GER.campos.datas.some(Boolean) || !(parseFloat(GER.campos.valorSessao) > 0))) { toast('Preencha o valor e ao menos uma data de sessão.'); return; }
  const conteudo = conteudoGerado();
  // Campos sem dado saem entre colchetes, como [CPF]: avisa antes de imprimir
  const falta = [...new Set(JSON.stringify(conteudo.assinaturas.concat(conteudo.corpo || [], conteudo.abertura || '', conteudo.localData, conteudo.clausulas || [])).match(/\[[^\]"{}[]{2,40}\]/g) || [])];
  if (falta.length && !confirma(`Faltam dados neste documento: ${falta.join(', ')}.\n\nEles ficam assim, entre colchetes. Salvar mesmo assim?`)) return;
  const doc = salvarDocumento(c, TIPO_SALVO[GER.tipo], `${TIPOS_DOCUMENTO[GER.tipo].label} ${dataBR(GER.campos.dataDocumento || hoje())}`, conteudo);
  salvar(`Documento gerado: ${doc.titulo}`, c.id); abrirDoc(conteudo);
};

// ------------------------------------------------------------
// Documentos salvos (todos os clientes)
// ------------------------------------------------------------
function docsSalvos(p) {
  const docs = D.documentos.filter(d => (!p.c || d.clienteId === p.c) && (!p.tipo || d.tipo === p.tipo)).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const tipos = [...new Set(D.documentos.map(d => d.tipo))];
  return `<div class="toolbar"><select class="pill-select" data-change="docsFiltro" data-k="c">${opt('', 'Todos os pacientes', p.c || '')}${optsClientes(p.c || '', () => true)}</select>
    <select class="pill-select" data-change="docsFiltro" data-k="tipo">${opt('', 'Todos os tipos', p.tipo || '')}${tipos.map(t => opt(t, TIPOS_DOC[t] || t, p.tipo || '')).join('')}</select></div>
  <div class="card">${tabelaDocs(docs, true)}</div>`;
}
CHANGE.docsFiltro = el => go('documentos', { ...ROTA.p, [el.dataset.k]: el.value });
