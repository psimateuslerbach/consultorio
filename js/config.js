'use strict';
// Configuração (agenda, serviços, formulário de sessão, modelos, anamnese,
// formas de pagamento, categorias, lembrete) e Minha clínica (meus dados,
// exportar/importar registros, segurança, logs).

const ABAS_CFG = [['agenda', 'Agenda'], ['servicos', 'Serviços'], ['formulario', 'Formulário de sessão'], ['modelos', 'Modelos de documento'], ['anamnese', 'Modelos de anamnese'], ['formas', 'Formas de pagamento'], ['tipos', 'Tipos de receita'], ['categorias', 'Categorias financeiras'], ['lembrete', 'Lembrete de sessão']];

VIEWS.config = p => {
  const aba = p.aba || 'agenda';
  return pageHead('Configuração') + subnav(ABAS_CFG, aba, 'abaCfg') + { agenda: cfgAgenda, servicos: cfgServicos, formulario: cfgFormulario, modelos: cfgModelos, anamnese: cfgAnamnese, formas: cfgFormas, tipos: cfgTipos, categorias: cfgCategorias, lembrete: cfgLembrete }[aba](p);
};
ACT.abaCfg = el => go('config', { aba: el.dataset.k });

function cfgAgenda() {
  const a = D.config.agenda;
  return `<form data-submit="salvarCfgAgenda" class="card">
    <div class="cols">${campo('Visualização da agenda (minutos por horário)', inp('intervalo', a.intervalo, 'type="number" min="10" max="120" step="5"'))}
    ${campo('Início dos atendimentos', inp('inicio', a.inicio, 'type="time"'))}${campo('Término dos atendimentos', inp('fim', a.fim, 'type="time"'))}
    ${campo('Duração padrão da sessão (min)', inp('duracao', a.duracao, 'type="number" min="10" max="240"'))}</div>
    ${chk('ocultarFds', a.ocultarFds, 'Ocultar sábado e domingo na semana (aparecem se tiverem sessão)')}
    <div class="sheet-foot"><button class="btn btn-primary">Salvar</button></div></form>`;
}
SUBMIT.salvarCfgAgenda = (f, d) => { Object.assign(D.config.agenda, { intervalo: +d.intervalo || 50, inicio: d.inicio, fim: d.fim, duracao: +d.duracao || 50, ocultarFds: d.ocultarFds }); salvar('Configuração da agenda'); toast('Salvo.'); };

function cfgServicos() {
  const ativos = D.config.servicos.filter(s => !s.arquivado), arq = D.config.servicos.filter(s => s.arquivado);
  const faltam = SERVICOS_SUGERIDOS.filter(n => !D.config.servicos.some(s => normTxt(s.nome) === normTxt(n)));
  return `<form data-submit="servicoRapido" class="card" style="margin-bottom:14px">${campo('Adicionar um serviço', `<span style="display:flex;gap:8px"><input type="text" name="nome" maxlength="60" placeholder="Escreva o nome do serviço" autocomplete="off" required><button class="btn btn-primary">Adicionar</button></span>`)}
    ${faltam.length ? `<p class="tiny" style="margin:12px 0 6px">Ou toque numa sugestão:</p><div class="chips">${faltam.map(n => `<button type="button" class="chip" data-act="servicoSugerido" data-n="${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>` : ''}</form>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Serviço</th><th>Padrão?</th><th class="num">Valor base</th><th class="num">Duração</th><th></th></tr></thead><tbody>
  ${ativos.map(s => `<tr><td class="wrap">${esc(s.nome)}</td><td>${s.padrao ? badge('Sim', 'ok') : '—'}</td><td class="num">${s.valor ? moedaBR(s.valor) : '—'}</td><td class="num">${s.duracao} min</td><td><button class="btn btn-sm" data-act="editarServico" data-id="${s.id}">Editar</button></td></tr>`).join('')}
  </tbody></table></div></div>
  ${arq.length ? `<div class="card" style="margin-top:14px"><div class="card-h"><h2>Arquivados</h2></div><p class="tiny" style="margin-top:0">Não aparecem para escolher, mas continuam nas sessões antigas.</p>${arq.map(s => `<div class="row"><div class="main"><div class="t">${esc(s.nome)}</div></div><button class="btn btn-sm" data-act="reativarServico" data-id="${s.id}">Reativar</button></div>`).join('')}</div>` : ''}
  <p class="tiny">O valor base preenche o plano de clientes novos. O valor cobrado é sempre o do plano de cada cliente; para cobrar diferente numa sessão, edite a sessão.</p>`;
}
function adicionarServico(nome) {
  nome = nome.trim().replace(/\s+/g, ' '); if (!nome) return;
  const ja = D.config.servicos.find(s => normTxt(s.nome) === normTxt(nome));
  if (ja && !ja.arquivado) { toast(`"${ja.nome}" já está na lista.`); return; }
  if (ja) ja.arquivado = false; else D.config.servicos.push(servicoNovo(nome));
  salvar(`Serviço adicionado: ${nome}`); toast(`"${nome}" adicionado.`);
}
SUBMIT.servicoRapido = (f, d) => adicionarServico(d.nome);
ACT.servicoSugerido = el => adicionarServico(el.dataset.n);
ACT.reativarServico = el => { const s = servico(el.dataset.id); s.arquivado = false; salvar(`Serviço reativado: ${s.nome}`); };
ACT.editarServico = el => {
  const s = servico(el.dataset.id);
  abrirFolha(() => ({
    title: 'Editar serviço',
    body: `<form data-submit="salvarServico" data-id="${s.id}" id="f-sv">${campo('Nome', inp('nome', s.nome, 'type="text" maxlength="60" required'), true)}
      ${campo('Como sai no recibo, depois de "sessões de"', inp('recibo', s.recibo, 'type="text" maxlength="80" placeholder="psicoterapia"'))}
      <div class="cols">${campo('Valor base (R$)', inp('valor', s.valor || '', 'type="text" inputmode="decimal"'))}${campo('Duração (min)', inp('duracao', s.duracao || D.config.agenda.duracao, 'type="number" min="10"'))}</div>
      ${s.padrao ? '<p class="tiny">Este é o serviço padrão. Para trocar, marque outro como padrão.</p>' : chk('padrao', false, 'Usar como serviço padrão')}</form>`,
    foot: `${D.config.servicos.filter(x => !x.arquivado).length > 1 ? `<button class="btn btn-danger" data-act="apagarServico" data-id="${s.id}">Excluir</button><span class="grow"></span>` : ''}<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-sv">Salvar</button>`,
  }));
};
SUBMIT.salvarServico = (f, d) => {
  const s = servico(f.dataset.id), nome = d.nome.trim();
  if (!nome) { toast('Escreva o nome do serviço.'); return; }
  if (D.config.servicos.some(x => x !== s && normTxt(x.nome) === normTxt(nome))) { toast('Já existe um serviço com esse nome.'); return; }
  // Recibo não personalizado acompanha a mudança de nome
  const recibo = d.recibo.trim(), acompanha = !recibo || (recibo === s.recibo && s.recibo === s.nome.toLowerCase());
  Object.assign(s, { nome, recibo: acompanha ? nome.toLowerCase() : recibo, valor: num(d.valor), duracao: +d.duracao || 50 });
  if (d.padrao) D.config.servicos.forEach(x => { x.padrao = x === s; });
  fecharFolha(); salvar('Serviço salvo');
};
// Em uso, só arquiva: trocar o serviço das sessões antigas mudaria o histórico
ACT.apagarServico = el => {
  const s = servico(el.dataset.id), emUso = [...D.sessoes, ...D.series, ...D.clientes].some(x => x.servicoId === s.id);
  if (!confirma(emUso ? `"${s.nome}" está em uso. Ele sai da lista de escolha, mas continua nas sessões e clientes que já o têm. Arquivar?` : `Excluir "${s.nome}"?`)) return;
  if (emUso) s.arquivado = true; else D.config.servicos = D.config.servicos.filter(x => x !== s);
  if (s.padrao) { s.padrao = false; D.config.servicos.find(x => !x.arquivado && x !== s).padrao = true; }
  fecharFolha(); salvar(emUso ? 'Serviço arquivado' : 'Serviço excluído');
};

function cfgFormulario(p) {
  const sv = D.config.servicos.find(x => x.id === p.sv) || servicoPadrao();
  return `<div class="hint-box">Escolha quais campos aparecem na anotação de cada serviço. A <b>Ficha de evolução</b> é o registro oficial que vai para o prontuário; os outros campos são privados.</div>
  <form data-submit="salvarFormulario" data-id="${sv.id}" class="card">
    ${campo('Serviço', `<select data-change="trocaServicoForm">${optsServicos(sv.id)}</select>`)}
    ${CAMPOS_SESSAO.map(c => `<label class="cb"><input type="checkbox" name="campos[]" value="${c.id}"${sv.campos.includes(c.id) ? ' checked' : ''}${c.oficial ? ' disabled checked' : ''}><span>${esc(c.label)} ${c.oficial ? '<span class="badge ok">prontuário</span>' : '<span class="badge">privado</span>'}</span></label>`).join('')}
    <div class="sheet-foot"><button class="btn btn-primary">Salvar</button></div></form>`;
}
CHANGE.trocaServicoForm = el => go('config', { aba: 'formulario', sv: el.value });
SUBMIT.salvarFormulario = (f, d) => { const sv = servico(f.dataset.id); sv.campos = [...new Set([...(d.campos || []), 'evolucao'])]; salvar('Formulário de sessão atualizado'); toast('Salvo.'); };

function cfgModelos() {
  return `<div class="hint-box">Modelos com marcadores dinâmicos: <code>{{NOME_CLIENTE}}</code> vira o nome do cliente, <code>{{LISTA_SESSOES}}</code> as datas, e assim por diante. O modelo do tipo Recibo é usado ao registrar pagamentos.</div>
  <div class="toolbar"><button class="btn btn-primary" data-act="editarModelo">+ Adicionar modelo</button><button class="btn" data-act="restaurarModelos">Importar modelos pré-definidos</button></div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Título</th><th></th></tr></thead><tbody>
  ${D.config.modelos.map(m => `<tr class="click" data-act="editarModelo" data-id="${m.id}"><td>${badge(TIPOS_DOC[m.tipo] || m.tipo, 'acc')}</td><td>${esc(m.titulo)}</td><td><button class="btn btn-sm">Editar</button></td></tr>`).join('')}
  </tbody></table></div></div>`;
}
ACT.editarModelo = el => {
  const m = D.config.modelos.find(x => x.id === el.dataset.id);
  abrirFolha(() => ({
    title: m ? 'Editar modelo' : 'Novo modelo', wide: true,
    body: `<form data-submit="salvarModelo" data-id="${m?.id || ''}" id="f-modelo"><div class="cols">${campo('Tipo', `<select name="tipo">${Object.entries(TIPOS_DOC).filter(([k]) => k !== 'irpf').map(([k, l]) => opt(k, l, m?.tipo || 'declaracao')).join('')}</select>`, true)}${campo('Título', inp('titulo', m?.titulo || '', 'type="text" required'), true)}</div>
      ${campo('Conteúdo', txa('corpo', m?.corpo || '', 'class="tall" style="min-height:240px"'))}
      <details class="sec" style="margin-top:10px" open><summary>Marcadores</summary><div class="in"><div class="chips">${MARCADORES.map(([k, l]) => `<button type="button" class="chip" data-act="inserirMarcador" data-k="${k}" title="${esc(l)}">{{${k}}}</button>`).join('')}</div></div></details></form>`,
    foot: `${m ? `<button class="btn btn-danger" data-act="apagarModelo" data-id="${m.id}">Excluir</button><span class="grow"></span>` : ''}<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-modelo">Salvar</button>`,
  }));
};
SUBMIT.salvarModelo = (f, d) => {
  let m = D.config.modelos.find(x => x.id === f.dataset.id);
  if (!m) { m = { id: uid() }; D.config.modelos.push(m); }
  Object.assign(m, { tipo: d.tipo, titulo: d.titulo.trim(), corpo: d.corpo });
  fecharFolha(); salvar('Modelo de documento salvo');
};
ACT.apagarModelo = el => { if (!confirma('Excluir este modelo? Documentos já gerados não mudam.')) return; D.config.modelos = D.config.modelos.filter(x => x.id !== el.dataset.id); fecharFolha(); salvar('Modelo excluído'); };
ACT.restaurarModelos = () => { const faltam = modelosPadrao().filter(m => !D.config.modelos.some(x => x.id === m.id)); if (!faltam.length) { toast('Os modelos pré-definidos já estão na lista.'); return; } D.config.modelos.push(...faltam); salvar('Modelos pré-definidos importados'); };

function cfgAnamnese(p) {
  const g = p.g || 'adulto';
  const secs = D.config.anamnese[g] || [];
  return `<div class="hint-box">Uma seção por bloco: primeira linha é o título da seção; as linhas seguintes são as perguntas. Separe seções com uma linha em branco. Formulários já preenchidos mantêm as respostas das perguntas que continuarem iguais.</div>
  <form data-submit="salvarModeloAnamnese" data-g="${g}" class="card">${campo('Grupo', `<select data-change="trocaGrupoAnam">${opts(Object.entries(GRUPOS_ANAMNESE), g)}</select>`)}
    ${campo('Modelo', txa('texto', secs.map(s => [s.secao, ...s.perguntas].join('\n')).join('\n\n'), 'class="tall" style="min-height:360px"'))}
    <div class="sheet-foot"><button type="button" class="btn" data-act="restaurarAnamnese" data-g="${g}">Restaurar padrão</button><button class="btn btn-primary">Salvar</button></div></form>`;
}
CHANGE.trocaGrupoAnam = el => go('config', { aba: 'anamnese', g: el.value });
SUBMIT.salvarModeloAnamnese = (f, d) => {
  D.config.anamnese[f.dataset.g] = d.texto.split(/\n\s*\n/).map(b => b.split('\n').map(x => x.trim()).filter(Boolean)).filter(b => b.length).map(([secao, ...perguntas]) => ({ secao, perguntas }));
  salvar('Modelo de anamnese atualizado'); toast('Salvo.');
};
ACT.restaurarAnamnese = el => { if (!confirma('Voltar este grupo ao modelo padrão?')) return; D.config.anamnese[el.dataset.g] = anamnesePadrao()[el.dataset.g]; salvar('Modelo de anamnese restaurado'); };

function cfgFormas() {
  return `<form data-submit="salvarFormas" class="card"><p class="small muted" style="margin-top:0">"Dias para receber" alimenta o fluxo de caixa (ex.: cartão de crédito cai em 30 dias).</p>
    ${D.config.formas.map((f, i) => `<div class="cols">${campo(i ? '' : 'Nome', inp(`nome${i}`, f.nome, 'type="text"'))}${campo(i ? '' : 'Dias para receber', inp(`dias${i}`, f.dias, 'type="number" min="0" max="120"'))}</div>`).join('')}
    <div class="cols">${campo('Nova forma', inp('novaNome', '', 'type="text" placeholder="Ex.: boleto"'))}${campo('Dias', inp('novaDias', 0, 'type="number" min="0"'))}</div>
    <div class="sheet-foot"><button class="btn btn-primary">Salvar</button></div></form>`;
}
SUBMIT.salvarFormas = (f, d) => {
  D.config.formas.forEach((x, i) => { x.nome = (d[`nome${i}`] || x.nome).trim(); x.dias = Math.max(0, +d[`dias${i}`] || 0); });
  if (d.novaNome.trim()) D.config.formas.push({ id: uid(), nome: d.novaNome.trim(), dias: Math.max(0, +d.novaDias || 0) });
  salvar('Formas de pagamento atualizadas'); toast('Salvo.');
};

// Tipos de receita e despesa: Clínica, Particular, Aulas... valem para os dois
const usosTipo = id => [...D.lancamentos.map(l => l.prop || 'clinica'), ...D.sessoes.filter(s => s.valor > 0).map(tipoSessao), ...D.clientes.map(c => c.plano.prop || 'clinica')].filter(x => x === id).length;
function cfgTipos() {
  const ativos = D.config.tipos.filter(t => !t.arquivado), arq = D.config.tipos.filter(t => t.arquivado);
  const faltam = TIPOS_SUGERIDOS.filter(n => !D.config.tipos.some(t => normTxt(t.nome) === normTxt(n)));
  return `<div class="hint-box">Separe de onde vem o dinheiro, como clínica, aulas ou palestras. Os mesmos tipos servem para receitas e despesas, e aparecem como filtro no Financeiro.</div>
  <form data-submit="novoTipo" class="card" style="margin-bottom:14px">${campo('Adicionar um tipo', `<span style="display:flex;gap:8px"><input type="text" name="nome" maxlength="60" placeholder="Escreva o tipo" autocomplete="off" required><button class="btn btn-primary">Adicionar</button></span>`)}
    ${faltam.length ? `<p class="tiny" style="margin:12px 0 6px">Ou toque numa sugestão:</p><div class="chips">${faltam.map(n => `<button type="button" class="chip" data-act="tipoSugerido" data-n="${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>` : ''}</form>
  <div class="card">${ativos.map(t => `<div class="row"><div class="main" data-act="editarTipo" data-id="${t.id}"><div class="t">${esc(t.nome)}</div><div class="s">${usosTipo(t.id) ? 'em uso' : 'sem uso ainda'}</div></div><button class="btn btn-sm" data-act="editarTipo" data-id="${t.id}">Editar</button></div>`).join('')}</div>
  ${arq.length ? `<div class="card" style="margin-top:14px"><div class="card-h"><h2>Arquivados</h2></div>${arq.map(t => `<div class="row"><div class="main"><div class="t">${esc(t.nome)}</div></div><button class="btn btn-sm" data-act="reativarTipo" data-id="${t.id}">Reativar</button></div>`).join('')}</div>` : ''}`;
}
const adicionarTipo = nome => { nome = nome.trim().replace(/\s+/g, ' '); if (!nome) return; const n = D.config.tipos.length, t = LISTAS.tipo.criar(nome); salvar(`Tipo de receita: ${t.nome}`); toast(D.config.tipos.length > n ? `"${t.nome}" adicionado.` : `"${t.nome}" já está na lista.`); };
SUBMIT.novoTipo = (f, d) => adicionarTipo(d.nome);
ACT.tipoSugerido = el => adicionarTipo(el.dataset.n);
ACT.reativarTipo = el => { tipoFin(el.dataset.id).arquivado = false; salvar('Tipo reativado'); };
ACT.editarTipo = el => {
  const t = tipoFin(el.dataset.id);
  abrirFolha(() => ({
    title: 'Editar tipo',
    body: `<form data-submit="salvarTipo" data-id="${t.id}" id="f-tipo">${campo('Nome', inp('nome', t.nome, 'type="text" maxlength="60" required'), true)}</form>`,
    foot: `${t.id === 'clinica' ? '' : `<button class="btn btn-danger" data-act="apagarTipo" data-id="${t.id}">Excluir</button><span class="grow"></span>`}<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-tipo">Salvar</button>`,
  }));
};
SUBMIT.salvarTipo = (f, d) => {
  const t = tipoFin(f.dataset.id), nome = d.nome.trim();
  if (!nome || D.config.tipos.some(x => x !== t && normTxt(x.nome) === normTxt(nome))) { toast(nome ? 'Já existe um tipo com esse nome.' : 'Escreva o nome.'); return; }
  t.nome = nome; fecharFolha(); salvar('Tipo renomeado');
};
ACT.apagarTipo = el => {
  const t = tipoFin(el.dataset.id), n = usosTipo(t.id);
  if (!confirma(n ? `"${t.nome}" está em uso. Ele sai das opções, mas continua no que já foi lançado. Arquivar?` : `Excluir "${t.nome}"?`)) return;
  if (n) t.arquivado = true; else D.config.tipos = D.config.tipos.filter(x => x !== t);
  fecharFolha(); salvar(n ? 'Tipo arquivado' : 'Tipo excluído');
};

function cfgCategorias() {
  const tipos = { receita: 'Receita', fixa: 'Despesa fixa', variavel: 'Despesa variável', imposto: 'Imposto' };
  return `<form data-submit="novaCategoria" class="toolbar card" style="padding:12px 14px"><input name="nome" placeholder="Nova categoria" style="flex:1;min-width:160px"><select name="tipo" style="width:auto">${opts(Object.entries(tipos), 'variavel')}</select><button class="btn btn-primary">Adicionar</button></form>
  <div class="card" style="margin-top:14px"><div class="table-wrap"><table><thead><tr><th>Nome</th><th>Tipo</th><th></th></tr></thead><tbody>
  ${D.config.categorias.map(c => `<tr><td>${esc(c.nome)}</td><td>${badge(tipos[c.tipo], c.tipo === 'receita' ? 'ok' : '')}</td><td>${D.lancamentos.some(l => l.categoriaId === c.id) ? '<span class="tiny">em uso</span>' : `<button class="btn btn-sm btn-ghost" data-act="apagarCategoria" data-id="${c.id}">✕</button>`}</td></tr>`).join('')}
  </tbody></table></div></div>`;
}
SUBMIT.novaCategoria = (f, d) => { if (!d.nome.trim()) return; D.config.categorias.push({ id: uid(), nome: d.nome.trim(), tipo: d.tipo }); salvar('Categoria criada'); };
ACT.apagarCategoria = el => { D.config.categorias = D.config.categorias.filter(c => c.id !== el.dataset.id); salvar('Categoria excluída'); };

function cfgLembrete() {
  const exemplo = D.config.lembrete.replace(/\{nome\}/g, 'Ana').replace(/\{quando\}/g, 'amanhã').replace(/\{data\}/g, dataBR(addDias(hoje(), 1))).replace(/\{hora\}/g, '14h');
  return `<form data-submit="salvarLembrete" class="card">
    <p class="small muted" style="margin-top:0">O botão 💬 abre o WhatsApp com esta mensagem pronta para o cliente (ou para o responsável, se marcado no cadastro). Nada é enviado sozinho e não usa créditos.</p>
    ${campo('Mensagem', txa('lembrete', D.config.lembrete, 'rows="4"'))}
    <p class="tiny">Use {nome} (primeiro nome), {quando} (hoje, amanhã ou o dia da semana), {data} e {hora}.</p>
    <div class="hint-box">Prévia: ${esc(exemplo)}</div>
    <div class="sheet-foot"><button class="btn btn-primary">Salvar</button></div></form>`;
}
SUBMIT.salvarLembrete = (f, d) => { D.config.lembrete = d.lembrete.trim() || dadosPadrao().config.lembrete; salvar('Mensagem de lembrete atualizada'); toast('Salvo.'); };

// ============================================================
// Minha clínica
// ============================================================
const ABAS_CLI = [['dados', 'Meus dados'], ['registros', 'Exportar e importar'], ['seguranca', 'Segurança'], ['logs', 'Logs do sistema']];
VIEWS.clinica = p => {
  const aba = p.aba || 'dados';
  return pageHead('Minha clínica') + subnav(ABAS_CLI, aba, 'abaCli') + { dados: cliDados, registros: cliRegistros, seguranca: cliSeguranca, logs: cliLogs }[aba](p);
};
ACT.abaCli = el => go('clinica', { aba: el.dataset.k });

const CORES_DOC = [['petroleo', 'Petróleo'], ['azul', 'Azul'], ['preto', 'Preto'], ['areia', 'Areia'], ['verde', 'Verde'], ['branco', 'Branco (sem faixa de cor)']];
function cliDados() {
  const p = D.perfil;
  return `<form data-submit="salvarPerfil" class="card"><p class="small muted" style="margin-top:0">Esses dados saem nos recibos, declarações e no prontuário.</p>
    <div class="cols">${campo('Nome completo', inp('nome', p.nome, 'type="text"'))}${campo('Profissão (como sai na assinatura)', inp('titulo', p.titulo, 'type="text" list="lista-titulos" placeholder="Psicóloga, Psicólogo, Psicanalista…"'))}${campo('Abordagem (sai no termo e no contrato)', inp('abordagem', p.abordagem, 'type="text" placeholder="psicanalítica, gestáltica…"'))}${campo('CRP', inp('crp', p.crp, 'type="text" placeholder="00/00000"'))}${campo('CPF', inp('cpf', p.cpf, 'type="text"'))}
    ${campo('Telefone', inp('telefone', p.telefone, 'type="tel"'))}${campo('E-mail', inp('email', p.email, 'type="email"'))}${campo('Cidade (local dos documentos)', inp('cidade', p.cidade, 'type="text"'))}${campo('UF', inp('uf', p.uf, 'type="text" maxlength="2"'))}</div>
    <datalist id="lista-titulos">${['Psicóloga', 'Psicólogo', 'Psicanalista', 'Psicoterapeuta'].map(t => `<option value="${t}">`).join('')}</datalist>
    ${campo('Endereço do consultório', inp('endereco', p.endereco, 'type="text"'))}
    ${campo('Cor dos documentos novos', `<select name="corDoc">${opts(CORES_DOC, corDoc())}</select>`)}
    <div class="sheet-foot"><button type="button" class="btn" data-act="previaPerfil">Ver um exemplo</button><button class="btn btn-primary">Salvar</button></div></form>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Minha logo</h2></div>
    <p class="small muted" style="margin-top:0">Aparece no menu e no topo dos documentos. ${MARCA.docClaro ? 'Sem enviar nada, vale a logo que já vem no app.' : 'Sem logo, os documentos saem com o seu nome e a sua profissão.'}</p>
    <div class="logo-previa">${p.logo ? `<img class="logo-propria" src="${esc(p.logo)}" alt="Logo atual">` : ''}<button class="btn" data-act="enviarLogo">${p.logo ? 'Trocar' : 'Enviar logo'}</button>${p.logo ? '<button class="btn btn-danger" data-act="removerLogo">Remover</button>' : ''}</div></div>`;
}
SUBMIT.salvarPerfil = (f, d) => { Object.assign(D.perfil, d); salvar('Meus dados atualizados'); toast('Salvo.'); };
ACT.previaPerfil = el => {
  const antes = { ...D.perfil };
  Object.assign(D.perfil, dadosForm(el.closest('form')));
  try { abrirDoc({ shell: 'letterhead', cor: corDoc(), titulo: 'Exemplo de documento', corpo: ['Assim ficam o cabeçalho, a cor e a assinatura dos seus documentos.'], localData: localData(), assinaturas: assinaturaProf() }); }
  finally { D.perfil = antes; }
};
// Mexer na logo redesenha a tela: guarda junto o que já foi digitado nos dados
const guardarPerfilAberto = () => { const f = $('form[data-submit="salvarPerfil"]'); if (f) Object.assign(D.perfil, dadosForm(f)); };
// Reduz a imagem antes de guardar: ela vai dentro do cofre, que tem espaço limitado
ACT.enviarLogo = async () => {
  const f = await escolherArquivo('image/png,image/jpeg,image/webp,image/svg+xml'); if (!f) return;
  try {
    const url = URL.createObjectURL(f), img = new Image();
    img.src = url; await img.decode();
    const w = img.naturalWidth || 600, h = img.naturalHeight || 300, k = Math.min(1, 700 / w, 700 / h);
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    let logo = cv.toDataURL('image/png');
    if (logo.length > 400000) { const c2 = cv.getContext('2d'); c2.globalCompositeOperation = 'destination-over'; c2.fillStyle = '#fff'; c2.fillRect(0, 0, cv.width, cv.height); logo = cv.toDataURL('image/jpeg', 0.85); }
    guardarPerfilAberto(); D.perfil.logo = logo; salvar('Logo atualizada'); toast('Logo salva.');
  } catch { toast('Não consegui ler essa imagem. Tente PNG ou JPG.'); }
};
ACT.removerLogo = () => { guardarPerfilAberto(); D.perfil.logo = ''; salvar('Logo removida'); };

function cliRegistros() {
  const demo = D.clientes.some(c => c.demo);
  return `${MARCA.importarApps ? viewImportar() : ''}<div class="grid c2" style="margin-top:14px">
    <div class="card"><div class="card-h"><h2>Backup completo</h2></div><p class="small muted">Arquivo criptografado com todos os dados. Só abre com a senha que você usa hoje. ${textoBackup()}${D.ultimoBackup ? ` Último: ${dataBR(D.ultimoBackup)}.` : ''}</p>
      <div class="toolbar"><button class="btn btn-primary" data-act="fazerBackup">💾 Fazer backup</button><button class="btn" data-act="exportarBackup">⬇ Baixar arquivo</button>${podeEscolherPasta() ? '<button class="btn" data-act="trocarPastaBackup">Escolher pasta</button>' : ''}<button class="btn" data-act="importarBackup">Restaurar backup</button></div></div>
    <div class="card"><div class="card-h"><h2>Planilhas</h2></div><p class="small muted">Arquivos CSV <b>sem criptografia</b>, para abrir no Excel. Guarde com cuidado.</p>
      <div class="toolbar"><button class="btn" data-act="exportarClientes">Clientes</button><button class="btn" data-act="exportarTodasSessoes">Sessões</button><button class="btn" data-act="exportarPagamentos">Pagamentos</button></div></div>
    <div class="card"><div class="card-h"><h2>Dados fictícios</h2></div><p class="small muted">Clientes, sessões e pagamentos inventados para testar o sistema.</p>
      <div class="toolbar">${demo ? '<button class="btn btn-danger" data-act="removerExemplo">Remover dados fictícios</button>' : '<button class="btn" data-act="carregarExemplo">Carregar dados fictícios</button>'}</div></div>
  </div>`;
}
ACT.importarBackup = () => escolherBackup(true);
ACT.exportarTodasSessoes = () => {
  const linhas = [['Data', 'Início', 'Fim', 'Cliente', 'Situação', 'Modalidade', 'Valor', 'Pago em']];
  [...D.sessoes].sort(ordSessao).forEach(s => linhas.push([dataBR(s.data), s.inicio, s.fim, nomeCliente(cliente(s.clienteId)), SIT[s.situacao].l, s.modalidade, cobravel(s) ? String(s.valor).replace('.', ',') : '0', s.pagamentoId ? dataBR(pagamento(s.pagamentoId)?.data) : '']));
  baixarArquivo(`sessoes-${hoje()}.csv`, csv(linhas), 'text/csv'); registrar('Sessões exportadas'); persistir();
};
ACT.exportarPagamentos = () => {
  const linhas = [['Data', 'Cliente', 'Pagador', 'CPF pagador', 'Forma', 'Valor', 'Recibo', 'Receita Saúde']];
  [...D.pagamentos].sort((a, b) => a.data.localeCompare(b.data)).forEach(p => { const c = cliente(p.clienteId); const pag = c ? pagadorDe(c) : {}; linhas.push([dataBR(p.data), nomeCliente(c), pag.nome, pag.cpf, forma(p.formaId)?.nome, String(p.valor).replace('.', ','), p.recibo, p.rs || '']); });
  baixarArquivo(`pagamentos-${hoje()}.csv`, csv(linhas), 'text/csv'); registrar('Pagamentos exportados'); persistir();
};

function cliSeguranca() {
  return `<div class="grid c2">
    <form data-submit="trocarSenha" class="card"><div class="card-h"><h2>Trocar senha</h2></div>
      ${campo('Nova senha', '<input type="password" name="s1" minlength="12" required autocomplete="new-password">')}${campo('Repita', '<input type="password" name="s2" minlength="12" required autocomplete="new-password">')}
      <p class="tiny">Não existe recuperação de senha. Se esquecer, só um backup com a senha antiga salva os dados.</p>
      <div class="sheet-foot"><button class="btn btn-primary">Trocar</button></div></form>
    <form data-submit="salvarAutoLock" class="card"><div class="card-h"><h2>Bloqueio automático</h2></div>
      ${campo('Bloquear após quantos minutos sem uso', inp('autoLock', D.config.autoLock, 'type="number" min="1" max="240"'))}
      <div class="sheet-foot"><button class="btn btn-primary">Salvar</button></div></form>
    <div class="card"><div class="card-h"><h2>Apagar tudo</h2></div><p class="small muted">Remove o cofre deste aparelho. Baixe um backup antes. Os arquivos de backup não são apagados.</p><button class="btn btn-danger" data-act="apagarTudo">Apagar todos os dados</button></div>
  </div>`;
}
SUBMIT.trocarSenha = async (f, d) => {
  if (d.s1.length < 12 || d.s1 !== d.s2) { toast('As senhas precisam ter 12 caracteres ou mais e ser iguais.'); return; }
  concluirAutosave(); await salvando;
  KEY = await criarCofre(d.s1, D); registrar('Senha trocada'); persistir(); f.reset(); toast('Senha trocada. Faça um backup novo: os antigos abrem com a senha antiga.');
};
SUBMIT.salvarAutoLock = (f, d) => { D.config.autoLock = Math.max(1, +d.autoLock || 15); salvar('Bloqueio automático alterado'); toast('Salvo.'); };
ACT.apagarTudo = async () => {
  if (!confirma('Apagar TODOS os dados deste aparelho? Isso não pode ser desfeito.')) return;
  if (prompt('Para confirmar, digite APAGAR') !== 'APAGAR') return;
  D = null; KEY = null; await salvando; await resetarCofre(); location.reload();
};

function cliLogs(p) {
  const cid = p.c || '';
  const lista = D.log.filter(l => !cid || l.c === cid).slice(0, 200);
  return `<div class="toolbar"><select class="pill-select" data-change="filtroLog">${opt('', 'Todos os clientes', cid)}${optsClientes(cid, () => true)}</select></div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Quando</th><th>Ação</th><th>Cliente</th></tr></thead><tbody>
  ${lista.length ? lista.map(l => { const dt = new Date(l.t); return `<tr><td>${dataBR(isoOf(dt))} ${dt.toTimeString().slice(0, 5)}</td><td class="wrap">${esc(l.a)}</td><td class="sens">${l.c ? esc(nomeV(cliente(l.c))) : '—'}</td></tr>`; }).join('') : `<tr><td colspan="3">${vazio('Sem registros.')}</td></tr>`}
  </tbody></table></div></div><p class="tiny">Trilha das últimas ações. Fica dentro do cofre, criptografada.</p>`;
}
CHANGE.filtroLog = el => go('clinica', { aba: 'logs', c: el.value });
