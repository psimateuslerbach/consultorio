'use strict';
// Documentos: modelos com marcadores dinâmicos {{...}}, documentos do
// cliente (gerar, ver, editar, excluir), recibo de pagamento, comprovante
// de sessões, prontuário psicológico e recibo anual (IRPF).

const MARCADORES = [
  ['NOME_CLIENTE', 'Nome do cliente'], ['NOME_SOCIAL', 'Nome social'], ['CPF_CLIENTE', 'CPF do cliente'], ['RG_CLIENTE', 'RG do cliente'],
  ['NASCIMENTO_CLIENTE', 'Nascimento do cliente'], ['ENDERECO_CLIENTE', 'Endereço do cliente'], ['TELEFONE_CLIENTE', 'Celular do cliente'], ['EMAIL_CLIENTE', 'E-mail do cliente'],
  ['NOME_RESPONSAVEL', 'Nome do responsável'], ['CPF_RESPONSAVEL', 'CPF do responsável'], ['PAGADOR', 'Pagador (responsável ou cliente)'], ['CPF_PAGADOR', 'CPF do pagador'],
  ['NOME_PROFISSIONAL', 'Nome do profissional'], ['CRP', 'Nº do conselho'], ['CPF_PROFISSIONAL', 'CPF do profissional'],
  ['INICIO_ATENDIMENTO', 'Início do atendimento'], ['MODALIDADE', 'Modalidade'], ['SERVICO', 'Serviço (como sai no recibo)'], ['VALOR_SESSAO', 'Valor da sessão'],
  ['DATA_SESSAO', 'Data da sessão escolhida'], ['HORA_INICIO', 'Início da sessão'], ['HORA_FIM', 'Fim da sessão'],
  ['DIA', 'Dia'], ['MES', 'Mês'], ['ANO', 'Ano'], ['DATA_ATUAL', 'Data atual'], ['DATA_EXTENSO', 'Data por extenso'],
  ['DATA_PAGAMENTO', 'Data de pagamento (recibos)'], ['LISTA_SESSOES', 'Lista de sessões (recibos)'], ['VALOR_TOTAL', 'Valor total (recibos)'], ['VALOR_EXTENSO', 'Valor por extenso (recibos)'],
];

function valoresMarcadores(c, ctx = {}) {
  const r = c?.responsavel || {}, e = c?.endereco || {}, pag = c ? pagadorDe(c) : {};
  const s = ctx.sessao, t = hoje();
  return {
    NOME_CLIENTE: c?.nome, NOME_SOCIAL: c?.nomeSocial, CPF_CLIENTE: c?.cpf, RG_CLIENTE: c?.rg, NASCIMENTO_CLIENTE: dataBR(c?.nascimento),
    ENDERECO_CLIENTE: [e.logradouro, e.numero, e.bairro, e.cidade, e.uf].filter(Boolean).join(', '), TELEFONE_CLIENTE: c?.celular, EMAIL_CLIENTE: c?.email,
    NOME_RESPONSAVEL: r.ativo ? r.nome : '', CPF_RESPONSAVEL: r.ativo ? r.cpf : '', PAGADOR: pag.nome, CPF_PAGADOR: pag.cpf,
    NOME_PROFISSIONAL: D.perfil.nome, CRP: D.perfil.crp, CPF_PROFISSIONAL: D.perfil.cpf,
    INICIO_ATENDIMENTO: dataBR(c?.inicio), MODALIDADE: c?.modalidade === 'online' ? 'online' : 'presencial', VALOR_SESSAO: c ? moedaBR(c.plano.valor) : '',
    SERVICO: servicosTxt(ctx.sessoes?.length ? ctx.sessoes : [s || { servicoId: c?.servicoId }]),
    DATA_SESSAO: s ? dataBR(s.data) : '', HORA_INICIO: s ? horaTxt(s.inicio) : '', HORA_FIM: s ? horaTxt(s.fim) : '',
    DIA: String(parseISO(t).getDate()), MES: MESES[parseISO(t).getMonth()], ANO: t.slice(0, 4), DATA_ATUAL: dataBR(t), DATA_EXTENSO: dataExtenso(t),
    DATA_PAGAMENTO: ctx.dataPagamento ? dataBR(ctx.dataPagamento) : '', LISTA_SESSOES: ctx.sessoes ? juntarE(ctx.sessoes.map(x => dataBR(x.data))) : '',
    VALOR_TOTAL: ctx.total != null ? moedaBR(ctx.total) : '', VALOR_EXTENSO: ctx.total != null ? extenso(ctx.total) : '',
  };
}
// Marcador sem valor fica visível entre colchetes, para o profissional notar
function aplicarMarcadores(txt, c, ctx) {
  const v = valoresMarcadores(c, ctx);
  return (txt || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in v ? (v[k] || `[${(MARCADORES.find(x => x[0] === k) || [, k])[1].toLowerCase()}]`) : m));
}
const paragrafos = txt => (txt || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

function conteudoDeModelo(modelo, c, ctx) {
  return {
    shell: modelo.tipo === 'recibo' ? 'teal' : 'letterhead', cor: corDoc(),
    titulo: modelo.titulo, corpo: paragrafos(aplicarMarcadores(modelo.corpo, c, ctx)),
    localData: localData(ctx.dataDoc || hoje()), assinaturas: assinaturaProf(),
  };
}
function salvarDocumento(c, tipo, titulo, conteudo) {
  const doc = { id: uid(), clienteId: c.id, tipo, titulo, conteudo, criadoEm: new Date().toISOString() };
  D.documentos.push(doc);
  return doc;
}

// Recibo de um pagamento (modelo "Recibo" + datas das sessões pagas)
function gerarReciboPagamento(pg) {
  const c = cliente(pg.clienteId);
  const modelo = D.config.modelos.find(m => m.tipo === 'recibo') || modelosPadrao()[0];
  const ss = pg.sessaoIds.map(sessao).filter(Boolean).sort(ordSessao);
  const conteudo = conteudoDeModelo(modelo, c, { sessoes: ss, total: pg.valor, dataPagamento: pg.data, dataDoc: pg.data });
  if (!ss.length && pg.lancIds.length) conteudo.corpo = [`Recebi de ${pagadorDe(c).nome}${pagadorDe(c).cpf ? `, CPF ${pagadorDe(c).cpf}` : ''}, a quantia de ${moedaBR(pg.valor)} (${extenso(pg.valor)}), referente a ${juntarE(pg.lancIds.map(id => D.lancamentos.find(l => l.id === id)).filter(Boolean).map(l => { const ss = l.auto ? sessoesDoPacote(l.clienteId, mesPacote(l)).filter(realizada) : []; return (l.descricao || 'serviços').toLowerCase() + (ss.length ? ` (${ss.length === 1 ? 'sessão' : 'sessões'} de ${juntarE(ss.map(s => dataBR(s.data)))})` : ''); }))} do atendimento psicológico de ${c.nome}.`, `Pagamento recebido em ${dataBR(pg.data)}.`];
  const doc = salvarDocumento(c, 'recibo', `Recibo ${dataBR(pg.data)}`, conteudo);
  pg.reciboDocId = doc.id;
  return doc;
}

// ------------------------------------------------------------
// Aba Documentos da ficha
// ------------------------------------------------------------
const tabelaDocs = (docs, comCliente) => (docs.length ? `<div class="table-wrap"><table><thead><tr>${comCliente ? '<th>Cliente</th>' : ''}<th>Tipo</th><th>Título</th><th>Data</th><th></th></tr></thead><tbody>
    ${docs.map(d => `<tr class="click" data-act="abrirDocumento" data-id="${d.id}">${comCliente ? `<td>${sens(nomeV(cliente(d.clienteId)))}</td>` : ''}<td>${badge(TIPOS_DOC[d.tipo] || d.tipo, 'acc')}</td><td>${esc(d.titulo)}</td><td>${dataBR(isoOf(new Date(d.criadoEm)))}</td><td><button class="btn btn-sm" data-act="editarDocumento" data-id="${d.id}">Editar</button> <button class="btn btn-sm btn-danger" data-act="excluirDocumento" data-id="${d.id}">Excluir</button></td></tr>`).join('')}
  </tbody></table></div>` : vazio('Nenhum documento ainda.'));
function abaDocumentos(c, p) {
  const filtro = p.tipo || '';
  const docs = D.documentos.filter(d => d.clienteId === c.id && (!filtro || d.tipo === filtro)).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  return `<div class="toolbar"><button class="btn btn-primary" data-act="gerarPara" data-c="${c.id}">+ Gerar documento</button><button class="btn" data-act="novoDocumento" data-c="${c.id}">Escrever com um modelo meu</button><span class="grow"></span>
    <select class="pill-select" data-change="filtroDocs" data-c="${c.id}">${opt('', 'Tipo de documento: todos', filtro)}${Object.entries(TIPOS_DOC).map(([k, l]) => opt(k, l, filtro)).join('')}</select></div>
  <div class="card">${tabelaDocs(docs)}</div>`;
}
CHANGE.filtroDocs = el => go('cliente', { id: el.dataset.c, aba: 'documentos', tipo: el.value });
ACT.abrirDocumento = el => { const d = D.documentos.find(x => x.id === el.dataset.id); if (d) { if (PILHA.length) fecharTodas(); abrirDoc(d.conteudo); } };
ACT.excluirDocumento = el => { const d = D.documentos.find(x => x.id === el.dataset.id); if (d && confirma(`Excluir "${d.titulo}"?`)) { D.documentos = D.documentos.filter(x => x.id !== d.id); salvar('Documento excluído', d.clienteId); } };

ACT.novoDocumento = el => {
  const c = cliente(el.dataset.c);
  const sessoesC = sessoesDo(c.id).filter(realizada).reverse();
  abrirFolha(() => ({
    title: 'Novo documento',
    wide: true,
    body: `<form data-submit="criarDocumento" data-c="${c.id}" id="f-doc">
      <div class="cols">${campo('Modelo', `<select name="modeloId" data-change="trocaModelo">${D.config.modelos.map(m => opt(m.id, m.titulo, '')).join('')}</select>`, true)}
      ${campo('Tipo de documento', `<select name="tipo">${Object.entries(TIPOS_DOC).filter(([k]) => k !== 'irpf').map(([k, l]) => opt(k, l, D.config.modelos[0]?.tipo)).join('')}</select>`, true)}
      ${campo('Sessão de referência', `<select name="sessaoId">${opt('', '—', '')}${sessoesC.map(s => opt(s.id, `${dataBR(s.data)} ${s.inicio}`, sessoesC[0]?.id)).join('')}</select>`)}</div>
      ${campo('Título', inp('titulo', D.config.modelos[0]?.titulo || '', 'type="text" required'), true)}
      ${campo('Conteúdo (use {{MARCADORES}}; linha em branco separa parágrafos)', txa('corpo', D.config.modelos[0]?.corpo || '', 'class="tall" style="min-height:220px"'))}
      <details class="sec" style="margin-top:10px"><summary>Marcadores disponíveis</summary><div class="in"><div class="chips">${MARCADORES.map(([k, l]) => `<button type="button" class="chip" data-act="inserirMarcador" data-k="${k}" title="${esc(l)}">{{${k}}}</button>`).join('')}</div></div></details>
    </form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn" data-act="previaDocumento">Visualizar</button><button class="btn btn-primary" form="f-doc">Salvar e abrir</button>`,
  }));
};
CHANGE.trocaModelo = el => {
  const m = D.config.modelos.find(x => x.id === el.value), f = el.form;
  if (!m) return;
  if (f.elements.corpo.value.trim() && f.elements.corpo.value !== (D.config.modelos.find(x => x.corpo === f.elements.corpo.value)?.corpo) && !confirma('Trocar o modelo substitui o texto atual. Continuar?')) return;
  f.elements.titulo.value = m.titulo; f.elements.corpo.value = m.corpo; f.elements.tipo.value = m.tipo;
};
ACT.inserirMarcador = el => {
  const ta = $('#f-doc textarea[name="corpo"], #f-modelo textarea[name="corpo"]'); if (!ta) return;
  const ins = `{{${el.dataset.k}}}`, a = ta.selectionStart ?? ta.value.length;
  ta.value = ta.value.slice(0, a) + ins + ta.value.slice(ta.selectionEnd ?? a); ta.focus(); ta.selectionStart = ta.selectionEnd = a + ins.length;
};
function conteudoDoForm(f) {
  const d = dadosForm(f), c = cliente(f.dataset.c);
  return { c, d, conteudo: conteudoDeModelo({ tipo: d.tipo, titulo: d.titulo, corpo: d.corpo }, c, { sessao: sessao(d.sessaoId) }) };
}
ACT.previaDocumento = () => { const f = $('#f-doc'); if (f) abrirDoc(conteudoDoForm(f).conteudo); };
SUBMIT.criarDocumento = f => {
  const { c, d, conteudo } = conteudoDoForm(f);
  if (!d.titulo.trim()) { toast('Dê um título.'); return; }
  salvarDocumento(c, d.tipo, d.titulo.trim(), conteudo);
  fecharTodas(); salvar(`Documento criado: ${d.titulo}`, c.id); abrirDoc(conteudo);
};
ACT.editarDocumento = el => {
  const doc = D.documentos.find(x => x.id === el.dataset.id), k = doc.conteudo;
  abrirFolha(() => ({
    title: 'Editar documento', wide: true,
    body: `<form data-submit="salvarEdicaoDoc" data-id="${doc.id}" id="f-edoc">${campo('Título no documento', inp('titulo', k.titulo, 'type="text"'))}
      ${k.abertura != null ? campo('Abertura', txa('abertura', k.abertura, 'class="tall"')) : ''}
      ${k.corpo ? campo('Texto (linha em branco separa parágrafos)', txa('corpo', k.corpo.join('\n\n'), 'class="tall" style="min-height:240px"')) : ''}
      ${(k.clausulas || []).map((c, i) => campo(c.titulo, txa(`cl${i}`, c.texto, 'class="tall" style="min-height:120px"'))).join('')}
      ${k.fechamento != null ? campo('Fechamento', txa('fechamento', k.fechamento)) : ''}
      ${k.clausulas ? '<p class="tiny">Apague todo o texto de uma seção para tirá-la do documento.</p>' : ''}</form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-edoc">Salvar</button>`,
  }));
};
SUBMIT.salvarEdicaoDoc = (f, d) => {
  const doc = D.documentos.find(x => x.id === f.dataset.id), k = doc.conteudo;
  k.titulo = d.titulo;
  if ('corpo' in d) k.corpo = paragrafos(d.corpo);
  if ('abertura' in d) k.abertura = d.abertura.trim();
  if ('fechamento' in d) k.fechamento = d.fechamento.trim();
  if (k.clausulas) k.clausulas = k.clausulas.map((c, i) => ({ ...c, texto: d[`cl${i}`].trim() })).filter(c => c.texto).map((c, i, arr) => (/^\d+\. /.test(c.titulo) ? { ...c, titulo: c.titulo.replace(/^\d+/, i + 1) } : c));
  doc.editadoEm = new Date().toISOString();
  fecharFolha(); salvar('Documento editado', doc.clienteId); abrirDoc(k);
};

// Recibo de sessões já pagas (opção da aba Sessões)
ACT.reciboSessoes = el => {
  const c = cliente(el.dataset.c);
  const pagas = sessoesDo(c.id).filter(s => s.pagamentoId && s.valor > 0).reverse();
  abrirFolha(() => ({
    title: 'Gerar recibo de pagamento',
    body: pagas.length ? `<form data-submit="criarReciboSessoes" data-c="${c.id}" id="f-rs"><p class="small">Marque as sessões pagas que entram neste recibo.</p>
      <div class="card" style="padding:4px 12px;max-height:280px;overflow:auto">${pagas.map(s => `<label class="cb" style="margin:8px 0"><input type="checkbox" name="ids[]" value="${s.id}"${mesDe(s.data) === mesDe(hoje()) ? ' checked' : ''}><span style="flex:1">${dataBR(s.data)} · pago em ${dataBR(pagamento(s.pagamentoId)?.data)}</span><b>${moedaBR(s.valor)}</b></label>`).join('')}</div>
      ${campo('Data do recibo', inp('data', hoje(), 'type="date"'))}</form>` : vazio('Nenhuma sessão paga ainda.', 'Registre o pagamento primeiro.'),
    foot: pagas.length ? `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-rs">Gerar recibo</button>` : '',
  }));
};
SUBMIT.criarReciboSessoes = (f, d) => {
  const c = cliente(f.dataset.c), ss = (d.ids || []).map(sessao).filter(Boolean).sort(ordSessao);
  if (!ss.length) { toast('Marque ao menos uma sessão.'); return; }
  const total = somar(ss, s => s.valor);
  const ultimoPg = ss.map(s => pagamento(s.pagamentoId)?.data).sort().pop();
  const modelo = D.config.modelos.find(m => m.tipo === 'recibo') || modelosPadrao()[0];
  const conteudo = conteudoDeModelo(modelo, c, { sessoes: ss, total, dataPagamento: ultimoPg, dataDoc: d.data });
  salvarDocumento(c, 'recibo', `Recibo ${dataBR(d.data)}`, conteudo);
  fecharTodas(); salvar('Recibo gerado', c.id); abrirDoc(conteudo);
};

// Comprovante de sessões realizadas num período
ACT.comprovanteSessoes = el => {
  const c = cliente(el.dataset.c);
  abrirFolha(() => ({
    title: 'Comprovante de sessões realizadas',
    body: `<form data-submit="criarComprovante" data-c="${c.id}" id="f-cp"><div class="cols">${campo('De', inp('de', mesDe(hoje()) + '-01', 'type="date"'))}${campo('Até', inp('ate', hoje(), 'type="date"'))}</div></form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-cp">Gerar</button>`,
  }));
};
SUBMIT.criarComprovante = (f, d) => {
  const c = cliente(f.dataset.c);
  const ss = sessoesDo(c.id).filter(s => realizada(s) && s.data >= d.de && s.data <= d.ate);
  if (!ss.length) { toast('Nenhuma sessão realizada nesse período.'); return; }
  const conteudo = { shell: 'letterhead', cor: corDoc(), titulo: 'Comprovante de comparecimento', corpo: [
    `Declaro, para os devidos fins, que ${c.nome}${c.cpf ? `, CPF ${c.cpf},` : ''} compareceu a ${ss.length} ${ss.length === 1 ? 'sessão' : 'sessões'} de atendimento psicológico comigo entre ${dataBR(d.de)} e ${dataBR(d.ate)}, nas seguintes datas${ss.some(s => s.inicio) ? ' e horários' : ''}:`,
    ss.map(s => (s.inicio ? `${dataBR(s.data)}, das ${horaTxt(s.inicio)} às ${horaTxt(s.fim)}` : dataBR(s.data))).join('\n'),
  ], localData: localData(), assinaturas: assinaturaProf() };
  salvarDocumento(c, 'declaracao', `Comprovante ${dataBR(d.de)} a ${dataBR(d.ate)}`, conteudo);
  fecharTodas(); salvar('Comprovante gerado', c.id); abrirDoc(conteudo);
};

// ------------------------------------------------------------
// Prontuário psicológico (registro documental — CFP)
// ------------------------------------------------------------
function montarProntuario(c, o) {
  const ss = sessoesDo(c.id).filter(s => (!o.de || s.data >= o.de) && (!o.ate || s.data <= o.ate));
  const realizadas = ss.filter(realizada);
  const ident = [`Nome: ${c.nome}`, c.nomeSocial ? `Nome social: ${c.nomeSocial}` : '', c.nascimento ? `Data de nascimento: ${dataBR(c.nascimento)}` : '', c.cpf ? `CPF: ${c.cpf}` : '',
    o.responsavel && c.responsavel.ativo ? `Responsável: ${c.responsavel.nome}${c.responsavel.cpf ? `, CPF ${c.responsavel.cpf}` : ''}` : '',
    c.inicio ? `Início do acompanhamento: ${dataBR(c.inicio)}` : '', `Modalidade: ${c.modalidade === 'online' ? 'online' : 'presencial'}`].filter(Boolean).join('\n');
  const cl = [{ titulo: 'Identificação', texto: ident }];
  if (c.acomp.demanda) cl.push({ titulo: 'Avaliação da demanda', texto: c.acomp.demanda });
  if (c.acomp.objetivos) cl.push({ titulo: 'Objetivos do trabalho', texto: c.acomp.objetivos });
  if (c.acomp.diagnostico) cl.push({ titulo: 'Hipótese diagnóstica', texto: c.acomp.diagnostico });
  if (o.listaPresencas) cl.push({ titulo: `Sessões realizadas (${realizadas.length})`, texto: realizadas.map(s => dataBR(s.data)).join(', ') || '—' });
  realizadas.filter(s => (s.campos.evolucao || '').trim()).forEach(s => cl.push({ titulo: `Evolução · ${dataBR(s.data)}`, texto: s.campos.evolucao.trim() }));
  if (o.faltas) {
    const f = ss.filter(s => s.situacao === 'ausente' || cancelada(s));
    if (f.length) cl.push({ titulo: 'Faltas e cancelamentos', texto: f.map(s => `${dataBR(s.data)} — ${SIT[s.situacao].l}${s.motivo ? `: ${s.motivo}` : ''}`).join('\n') });
  }
  if (o.campoFixo && c.campoFixo) cl.push({ titulo: 'Campo fixo', texto: c.campoFixo });
  if (c.acomp.encerramento) cl.push({ titulo: 'Registro de encerramento', texto: c.acomp.encerramento });
  const conteudo = { shell: 'letterhead', cor: 'branco', titulo: 'Prontuário psicológico', subtitulo: `${c.nome} · ${o.de ? dataBR(o.de) : 'início'} a ${o.ate ? dataBR(o.ate) : 'hoje'}`, clausulas: cl, localData: localData(), assinaturas: o.assinatura ? assinaturaProf() : [] };
  salvarDocumento(c, 'prontuario', `Prontuário ${o.de ? dataBR(o.de) : ''} a ${o.ate ? dataBR(o.ate) : ''}`.trim(), conteudo);
  registrar('Prontuário gerado', c.id); persistir();
  return conteudo;
}

// ------------------------------------------------------------
// Recibo anual (IRPF)
// ------------------------------------------------------------
function totaisIRPF(ano) {
  const por = {};
  for (const pg of D.pagamentos) {
    if (!pg.data.startsWith(ano) || !(pg.valor > 0)) continue;
    const x = (por[pg.clienteId] ||= { clienteId: pg.clienteId, total: 0, sessoes: 0, meses: {}, lista: [] });
    x.total += pg.valor; x.sessoes += pg.sessaoIds.length + (pg.qtdSessoes || 0);
    x.lista.push(...pg.sessaoIds.map(sessao).filter(Boolean));
    const mk = mesDe(pg.data); x.meses[mk] = (x.meses[mk] || 0) + pg.valor;
  }
  return Object.values(por).filter(x => cliente(x.clienteId)).sort((a, b) => nomeCliente(cliente(a.clienteId)).localeCompare(nomeCliente(cliente(b.clienteId)), 'pt-BR'));
}
function gerarReciboAnual(cid, ano) {
  const x = totaisIRPF(ano).find(t => t.clienteId === cid); if (!x) return null;
  const c = cliente(cid), pag = pagadorDe(c);
  const benef = pag.nome !== c.nome ? `, referente ao atendimento psicológico de ${c.nome}${c.cpf ? `, CPF ${c.cpf}` : ''}` : '';
  const conteudo = { shell: 'letterhead', cor: corDoc(), titulo: `Recibo anual de pagamentos · ${ano}`, corpo: [
    `Recebi de ${pag.nome}${pag.cpf ? `, CPF ${pag.cpf}` : ''}, durante o ano de ${ano}, a quantia total de ${moedaBR(x.total)} (${extenso(x.total)}), por ${x.sessoes ? `${x.sessoes} ${x.sessoes === 1 ? 'sessão' : 'sessões'} de ${servicosTxt(x.lista)}` : `serviços de ${servicosTxt([cliente(cid)])}`}${benef}.`,
    Object.entries(x.meses).sort().map(([mk, v]) => `${MESES[+mk.slice(5) - 1]}: ${moedaBR(v)}`).join('\n'),
    `Profissional: ${D.perfil.nome || '[seu nome]'}${D.perfil.cpf ? `, CPF ${D.perfil.cpf}` : ''}${registroProf() ? `, ${registroProf()}` : ''}. Documento para fins de declaração do Imposto de Renda.`,
  ], localData: localData(), assinaturas: assinaturaProf() };
  salvarDocumento(c, 'irpf', `Recibo anual ${ano}`, conteudo);
  return conteudo;
}
