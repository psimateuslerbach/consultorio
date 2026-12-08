'use strict';
// Clientes: listagem (status, busca, lista de espera) e ficha com abas
// Principal · Cadastro · Anamnese · Sessões · Financeiro · Documentos.

// ------------------------------------------------------------
// Listagem
// ------------------------------------------------------------
VIEWS.clientes = p => {
  const aba = p.aba || 'lista';
  const st = p.status || 'ativo';
  const q = normTxt(p.q || '');
  const tag = p.tag || '';
  const base = aba === 'espera' ? D.clientes.filter(c => c.status === 'espera') : D.clientes.filter(c => st === 'todos' || c.status === st);
  const lista = base.filter(c => (!q || normTxt(c.nome + ' ' + c.nomeSocial + ' ' + c.cpf + ' ' + c.celular).includes(q)) && (!tag || c.adicionais.tags.includes(tag)))
    .sort((a, b) => nomeCliente(a).localeCompare(nomeCliente(b), 'pt-BR'));
  const contagem = k => D.clientes.filter(c => k === 'todos' || c.status === k).length;
  const tags = [...new Set(D.clientes.flatMap(c => c.adicionais.tags))].sort();
  const proxima = c => D.sessoes.filter(s => s.clienteId === c.id && s.data >= hoje() && aguardando(s)).sort(ordSessao)[0];

  return `${pageHead('Clientes', `${D.clientes.filter(c => c.status === 'ativo').length} ativos`, `<button class="btn" data-act="opcoesClientes">⚙ Opções</button><button class="btn btn-primary" ${rotaAttr('cliente', { id: 'novo' })}>+ Adicionar cliente</button>`)}
  ${subnav([['lista', 'Listagem de clientes'], ['espera', `Lista de espera (${contagem('espera')})`]], aba, 'go', `data-r="clientes"`).replace(/data-k="(\w+)"/g, (m, k) => `data-p='${JSON.stringify({ aba: k })}'`)}
  <div class="toolbar">
    ${aba === 'lista' ? `<div class="chips">${['ativo', 'espera', 'alta', 'desativado', 'desistente', 'todos'].map(k => `<button class="chip${st === k ? ' on' : ''}" ${rotaAttr('clientes', { ...p, status: k })}>${k === 'todos' ? 'Todos' : STATUS_CLIENTE[k]}<span class="n">${contagem(k)}</span></button>`).join('')}</div>` : ''}
    <span class="grow"></span>
    ${tags.length ? `<select class="pill-select" data-change="filtroTag">${opt('', 'Todas as tags', tag)}${tags.map(t => opt(t, t, tag)).join('')}</select>` : ''}
    <input type="search" placeholder="Pesquisar cliente" value="${esc(p.q || '')}" data-change="filtroCliente" data-live style="max-width:240px">
  </div>
  <div class="card">
    ${lista.length ? lista.map(c => {
      const px = proxima(c);
      return `<div class="row"><span ${rotaAttr('cliente', { id: c.id })} style="cursor:pointer">${avatar(c)}</span>
        <div class="main" ${rotaAttr('cliente', { id: c.id })}><div class="t">${sens(nomeV(c))}</div>
        <div class="s">${badgeStatus(c)} ${c.adicionais.tags.map(t => badge(t, 'acc')).join(' ')} ${px ? `<span>Próxima: ${DIAS_C[diaSemana(px.data)]} ${dataCurta(px.data)} ${esc(px.inicio)}</span>` : ''}</div></div>
        <span class="small muted sens">${esc(c.celular || c.email || '')}</span></div>`;
    }).join('') : vazio(aba === 'espera' ? 'Ninguém na lista de espera.' : 'Nenhum cliente encontrado.', 'Ajuste os filtros ou adicione um cliente.')}
  </div>`;
};
let filtroTimer;
CHANGE.filtroCliente = el => { clearTimeout(filtroTimer); filtroTimer = setTimeout(() => { ROTA.p = { ...ROTA.p, q: el.value }; render(); const i = $('input[data-change="filtroCliente"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); };
CHANGE.filtroTag = el => go('clientes', { ...ROTA.p, tag: el.value });
ACT.opcoesClientes = () => abrirFolha(() => ({
  title: 'Opções da listagem',
  body: `<div class="radio-list">
    <label data-act="exportarClientes"><span>⬇</span><span>Exportar clientes (planilha CSV)<small>Abre no Excel ou Numbers.</small></span></label>
    <label data-act="privado"><span>◐</span><span>${D.config.privado ? 'Mostrar' : 'Ocultar'} dados sensíveis<small>Borra nomes, contatos e valores na tela (útil com tela compartilhada).</small></span></label>
  </div>`,
}));
ACT.exportarClientes = () => {
  const linhas = [['Nome', 'Nome social', 'Status', 'CPF', 'Celular', 'E-mail', 'Nascimento', 'Plano', 'Valor', 'Início', 'Tags', 'Responsável', 'CPF responsável']];
  D.clientes.forEach(c => linhas.push([c.nome, c.nomeSocial, STATUS_CLIENTE[c.status], c.cpf, c.celular, c.email, dataBR(c.nascimento), { sessao: 'Por sessão', mensal: 'Pacote mensal', isento: 'Isento' }[c.plano.tipo], c.plano.valor, dataBR(c.inicio), c.adicionais.tags.join(', '), c.responsavel.ativo ? c.responsavel.nome : '', c.responsavel.ativo ? c.responsavel.cpf : '']));
  baixarArquivo(`clientes-${hoje()}.csv`, csv(linhas), 'text/csv');
  registrar('Exportou lista de clientes'); persistir();
};

// Busca global (topo)
$('#busca').addEventListener('input', ev => {
  const q = normTxt(ev.target.value), box = $('#busca-res');
  if (!q || !D) { box.hidden = true; return; }
  const res = D.clientes.filter(c => normTxt(c.nome + ' ' + c.nomeSocial).includes(q)).slice(0, 8);
  box.innerHTML = res.length ? res.map(c => `<button ${rotaAttr('cliente', { id: c.id })}>${avatar(c)}<span><b class="sens">${esc(nomeV(c))}</b><br><span class="tiny">${STATUS_CLIENTE[c.status]}</span></span></button>`).join('') : `<div class="empty">Nenhum cliente.</div>`;
  box.hidden = false;
});
document.addEventListener('click', ev => { if (!ev.target.closest('.search')) { $('#busca-res').hidden = true; } else if (ev.target.closest('#busca-res button')) { $('#busca').value = ''; $('#busca-res').hidden = true; } });

// ------------------------------------------------------------
// Ficha
// ------------------------------------------------------------
const ABAS_FICHA = [['principal', 'Principal'], ['cadastro', 'Cadastro'], ['anamnese', 'Anamnese'], ['sessoes', 'Sessões'], ['financeiro', 'Financeiro'], ['documentos', 'Documentos']];

VIEWS.cliente = p => {
  if (p.id === 'novo') return pageHead('Novo cliente', 'Preencha o essencial agora; o resto pode vir depois.') + formCadastro(clienteNovo(), true);
  const c = cliente(p.id);
  if (!c) return vazio('Cliente não encontrado.');
  const aba = p.aba || 'principal';
  const corpo = { principal: abaPrincipal, cadastro: cc => formCadastro(cc, false), anamnese: abaAnamnese, sessoes: abaSessoes, financeiro: abaFinanceiroCliente, documentos: abaDocumentos }[aba](c, p);
  return `<div class="ficha-head">${avatar(c, true)}<div class="grow"><div class="nm sens">${esc(nomeV(c))}</div><div class="small muted">${badgeStatus(c)} ${c.nascimento ? `${idade(c.nascimento)} anos` : ''} ${c.responsavel.ativo ? '· com responsável' : ''}</div></div>
    <button class="btn" data-act="agendar" data-c="${c.id}">+ Agendar</button>
    <button class="btn" data-act="pagar" data-c="${c.id}">Pagar</button></div>
  ${subnav(ABAS_FICHA, aba, 'abaFicha', `data-id="${c.id}"`)}
  ${corpo}`;
};
ACT.abaFicha = el => go('cliente', { id: el.dataset.id, aba: el.dataset.k });

function abaPrincipal(c) {
  const ss = sessoesDo(c.id);
  const prox = ss.find(s => s.data >= hoje() && aguardando(s));
  const cont = { presente: 0, ausente: 0, cancel: 0, sem: 0 };
  ss.forEach(s => { if (realizada(s)) cont.presente++; else if (s.situacao === 'ausente') cont.ausente++; else if (cancelada(s)) cont.cancel++; else if (semPontuacao(s)) cont.sem++; });
  const abertos = abertosDoCliente(c.id).filter(it => it.venc <= hoje());
  const plano = { sessao: 'Por sessão', mensal: 'Pacote mensal', isento: 'Isento' }[c.plano.tipo];
  const venc = (VENCIMENTOS.find(v => v[0] === c.plano.vencimento) || VENCIMENTOS[0])[1].toLowerCase();
  return `<div class="grid c2">
    <div class="card"><div class="card-h"><h2>Dados principais</h2><button class="btn btn-sm" data-act="abaFicha" data-id="${c.id}" data-k="cadastro">Editar</button></div>
      <dl class="kv"><dt>Nome</dt><dd class="sens">${esc(c.nome)}</dd>${c.nomeSocial ? `<dt>Nome social</dt><dd class="sens">${esc(c.nomeSocial)}</dd>` : ''}
      <dt>Celular</dt><dd class="sens">${esc(c.celular || '—')}</dd><dt>CPF</dt><dd class="sens">${esc(c.cpf || '—')}</dd>
      <dt>E-mail</dt><dd class="sens">${esc(c.email || '—')}</dd><dt>Nascimento</dt><dd>${c.nascimento ? `${dataBR(c.nascimento)} (${idade(c.nascimento)} anos)` : '—'}</dd>
      ${c.responsavel.ativo ? `<dt>Responsável</dt><dd class="sens">${esc(c.responsavel.nome)} ${c.responsavel.parentesco ? `(${esc(c.responsavel.parentesco)})` : ''}</dd>` : ''}</dl>
    </div>
    <div class="card"><div class="card-h"><h2>Informações de atendimento</h2></div>
      <dl class="kv"><dt>Início das sessões</dt><dd>${c.inicio ? dataBR(c.inicio) : '—'}</dd><dt>Status</dt><dd>${badgeStatus(c)}</dd>
      <dt>Serviço</dt><dd>${esc(servico(c.servicoId)?.nome || '—')}</dd><dt>Modalidade</dt><dd>${c.modalidade === 'online' ? 'Online' : 'Presencial'}</dd>
      <dt>Próxima sessão</dt><dd>${prox ? `${DIAS[diaSemana(prox.data)]}, ${dataBR(prox.data)} às ${esc(prox.inicio)} ${botaoWhats(prox)}` : '—'}</dd></dl>
    </div>
    <div class="card"><div class="card-h"><h2>Painel</h2></div>
      <div class="counters"><div><b>${cont.presente}</b><span>Presentes</span></div><div><b>${cont.ausente}</b><span>Ausentes</span></div><div><b>${cont.cancel}</b><span>Canceladas</span></div><div><b>${cont.sem}</b><span>Sem presença</span></div></div>
    </div>
    <div class="card"><div class="card-h"><h2>Plano financeiro</h2></div>
      <dl class="kv"><dt>Plano</dt><dd>${plano}</dd>${c.plano.tipo !== 'isento' ? `<dt>Valor</dt><dd>${moeda(c.plano.valor)}${c.plano.tipo === 'mensal' ? ' / mês' : ' / sessão'}</dd><dt>Vencimento</dt><dd>${c.plano.tipo === 'mensal' ? c.plano.diaVenc === 'fim' ? 'último dia do mês' : `dia ${c.plano.diaVenc}` : venc}</dd>` : ''}
      <dt>Em aberto (vencido)</dt><dd>${abertos.length ? `<b style="color:var(--danger)">${moeda(somar(abertos, x => x.valor))}</b>` : 'nada'}</dd></dl>
    </div>
  </div>
  ${c.campoFixo ? `<div class="card" style="margin-top:14px"><div class="card-h"><h2>Campo fixo</h2></div><div class="small" style="white-space:pre-wrap">${esc(c.campoFixo)}</div></div>` : ''}`;
}

// ------------------------------------------------------------
// Cadastro (5 seções recolhíveis)
// ------------------------------------------------------------
function formCadastro(c, novo) {
  const r = c.responsavel, a = c.adicionais, e = c.endereco, pl = c.plano;
  return `<form data-submit="salvarCliente" data-id="${novo ? 'novo' : c.id}">
  <details class="sec" open><summary>1. Informações pessoais</summary><div class="in">
    ${campo('Nome completo', inp('nome', c.nome, 'type="text" required autofocus'), true)}
    <div class="cols">
      ${campo('Nome social', inp('nomeSocial', c.nomeSocial, 'type="text" placeholder="Se houver"'))}
      ${campo('Celular (WhatsApp)', inp('celular', c.celular, 'type="tel" placeholder="(61) 90000-0000"'))}
      ${campo('E-mail', inp('email', c.email, 'type="email"'))}
      ${campo('CPF', inp('cpf', c.cpf, 'type="text" inputmode="numeric"'))}
      ${campo('RG', inp('rg', c.rg, 'type="text"'))}
      ${campo('Data de nascimento', inp('nascimento', c.nascimento, 'type="date"'))}
      ${campo('Gênero', `<select name="genero">${opts([['', '—'], ['feminino', 'Feminino'], ['masculino', 'Masculino'], ['nao-binario', 'Não binário'], ['outro', 'Outro'], ['nao-informar', 'Prefere não informar']], c.genero)}</select>`)}
    </div>
    ${campo('Observações', txa('obs', c.obs))}
  </div></details>
  <details class="sec" open><summary>2. Atendimento e plano financeiro</summary><div class="in">
    <div class="cols">
      ${campo('Status', `<select name="status">${opts(Object.entries(STATUS_CLIENTE), c.status)}</select>`)}
      ${campo('Início das sessões', inp('inicio', c.inicio, 'type="date"'))}
      ${campoServico('Serviço', c.servicoId)}
      ${campo('Modalidade', `<select name="modalidade">${opts([['presencial', 'Presencial'], ['online', 'Online']], c.modalidade)}</select>`)}
      ${campo('Grupo (anamnese)', `<select name="grupo">${opts(Object.entries(GRUPOS_ANAMNESE), c.grupo)}</select>`)}
    </div>
    <div class="cols">
      ${campo('Plano financeiro', `<select name="plano.tipo" data-change="tipoPlano">${opts([['sessao', 'Por sessão'], ['mensal', 'Pacote mensal (valor fixo por mês)'], ['isento', 'Isento']], pl.tipo)}</select>`, true)}
      <label class="f" data-plano="valor"${pl.tipo === 'isento' ? ' hidden' : ''}><span>${pl.tipo === 'mensal' ? 'Valor do pacote por mês' : 'Valor da sessão'} (R$)</span>${inp('plano.valor', valorCampo(pl.valor), 'type="text" inputmode="decimal" placeholder="0,00"')}</label>
      <label class="f" data-plano="venc"${pl.tipo !== 'sessao' ? ' hidden' : ''}><span>Vencimento</span><select name="plano.vencimento" data-change="tipoPlano">${opts(VENCIMENTOS, pl.vencimento)}</select></label>
      <label class="f" data-plano="dia"${pl.tipo !== 'mensal' ? ' hidden' : ''}><span>Dia do vencimento</span><select name="plano.diaVenc">${opts([['fim', 'Último dia do mês'], ...Array.from({ length: 28 }, (_, i) => [i + 1, `Dia ${i + 1}`])], pl.diaVenc)}</select></label>
      <div data-plano="tipo"${pl.tipo === 'isento' ? ' hidden' : ''}>${campoLista('tipo', 'plano.prop', 'Tipo de receita', pl.prop || 'clinica')}</div>
      <label class="f" data-plano="forma"${pl.tipo === 'isento' ? ' hidden' : ''}><span>Forma de pagamento preferencial</span><select name="plano.forma">${optsFormas(pl.forma)}</select></label>
    </div>
    <p class="tiny" data-plano="explica">${explicaPlano(pl.tipo, pl.vencimento)}</p>
  </div></details>
  <details class="sec"><summary>3. Endereço</summary><div class="in"><div class="cols">
    ${campo('CEP', inp('endereco.cep', e.cep, 'type="text" inputmode="numeric"'))}
    ${campo('Cidade', inp('endereco.cidade', e.cidade, 'type="text"'))}
    ${campo('UF', inp('endereco.uf', e.uf, 'type="text" maxlength="2"'))}
    ${campo('Endereço', inp('endereco.logradouro', e.logradouro, 'type="text"'))}
    ${campo('Número', inp('endereco.numero', e.numero, 'type="text"'))}
    ${campo('Bairro', inp('endereco.bairro', e.bairro, 'type="text"'))}
    ${campo('Complemento', inp('endereco.complemento', e.complemento, 'type="text"'))}
  </div></div></details>
  <details class="sec"><summary>4. Dados adicionais</summary><div class="in"><div class="cols">
    ${campo('Naturalidade', inp('ad.naturalidade', a.naturalidade, 'type="text"'))}
    ${campo('Escolaridade', `<select name="ad.escolaridade">${opts([['', '—'], ['fund-inc', 'Fundamental incompleto'], ['fund', 'Fundamental completo'], ['medio-inc', 'Médio incompleto'], ['medio', 'Médio completo'], ['sup-inc', 'Superior incompleto'], ['sup', 'Superior completo'], ['pos', 'Pós-graduação'], ['infantil', 'Educação infantil']], a.escolaridade)}</select>`)}
    ${campo('Profissão', inp('ad.profissao', a.profissao, 'type="text"'))}
    ${campo('Contato de emergência', inp('ad.contatoNome', a.contatoNome, 'type="text" placeholder="Nome"'))}
    ${campo('Parentesco', inp('ad.contatoParentesco', a.contatoParentesco, 'type="text"'))}
    ${campo('Telefone do contato', inp('ad.contatoTelefone', a.contatoTelefone, 'type="tel"'))}
    ${campo('Onde nos conheceu?', inp('ad.origem', a.origem, 'type="text" list="lista-origem"'))}
    ${campo('Encaminhado por', inp('ad.encaminhadoPor', a.encaminhadoPor, 'type="text"'))}
    ${campo('Tags (separe por vírgula)', inp('ad.tags', a.tags.join(', '), 'type="text"'))}
    ${campo('Cor de identificação', `<input type="color" name="ad.cor" value="${esc(a.cor)}" style="height:42px;padding:4px;width:100%;border-radius:10px;border:1px solid var(--border)">`)}
  </div><datalist id="lista-origem">${['Indicação', 'Instagram', 'Google', 'Site', 'Outro profissional', 'Escola'].map(o => `<option value="${o}">`).join('')}</datalist></div></details>
  <details class="sec"${r.ativo ? ' open' : ''}><summary>5. Responsável</summary><div class="in">
    ${chk('resp.ativo', r.ativo, 'Cliente tem responsável (menor de idade ou outro motivo)')}
    <div class="cols">
      ${campo('Nome do responsável', inp('resp.nome', r.nome, 'type="text"'))}
      ${campo('Parentesco', inp('resp.parentesco', r.parentesco, 'type="text" placeholder="Mãe, pai, tutor…"'))}
      ${campo('CPF', inp('resp.cpf', r.cpf, 'type="text" inputmode="numeric"'))}
      ${campo('Celular', inp('resp.celular', r.celular, 'type="tel"'))}
      ${campo('E-mail', inp('resp.email', r.email, 'type="email"'))}
    </div>
    <p class="small muted" style="margin:14px 0 0">Segundo responsável (opcional, assina junto no termo e no contrato)</p>
    <div class="cols">
      ${campo('Nome', inp('resp2.nome', r.outro?.nome || '', 'type="text"'))}
      ${campo('Parentesco', inp('resp2.parentesco', r.outro?.parentesco || '', 'type="text"'))}
      ${campo('CPF', inp('resp2.cpf', r.outro?.cpf || '', 'type="text" inputmode="numeric"'))}
    </div>
    ${chk('resp.cobranca', r.cobranca, 'Recibos e Receita Saúde no nome e CPF do responsável')}
    ${chk('resp.lembretes', r.lembretes, 'Lembretes de sessão para o celular do responsável')}
  </div></details>
  <div class="sticky-foot">
    ${!novo ? `<button type="button" class="btn btn-danger" data-act="excluirCliente" data-id="${c.id}">Excluir cliente</button><span style="flex:1"></span>` : ''}
    <button class="btn btn-primary">${novo ? 'Salvar cliente' : 'Salvar alterações'}</button>
  </div>
  </form>`;
}
function explicaPlano(tipo, venc) {
  if (tipo === 'isento') return 'Sessões deste cliente não geram cobrança.';
  if (tipo === 'mensal') return 'Um valor por mês cobre todas as sessões dele. Os próximos meses com sessão na agenda já aparecem nas receitas previstas.';
  if (venc === 'fimMes') return 'Cada sessão vira um valor a receber, e todas as do mês vencem juntas no último dia dele.';
  return `Cada sessão vira um valor a receber, com vencimento ${{ dia: 'no dia da sessão', antes: 'um dia antes', depois: 'um dia depois' }[venc] || 'no dia da sessão'}.`;
}
CHANGE.tipoPlano = el => {
  const f = el.form, t = f.elements['plano.tipo'].value;
  f.querySelector('[data-plano="valor"]').hidden = t === 'isento';
  f.querySelector('[data-plano="valor"] span').textContent = (t === 'mensal' ? 'Valor do pacote por mês' : 'Valor da sessão') + ' (R$)';
  f.querySelector('[data-plano="venc"]').hidden = t !== 'sessao';
  f.querySelector('[data-plano="dia"]').hidden = t !== 'mensal';
  f.querySelector('[data-plano="forma"]').hidden = f.querySelector('[data-plano="tipo"]').hidden = t === 'isento';
  f.querySelector('[data-plano="explica"]').textContent = explicaPlano(t, f.elements['plano.vencimento'].value);
};

SUBMIT.salvarCliente = (f, d) => {
  const novo = f.dataset.id === 'novo';
  const c = novo ? clienteNovo() : cliente(f.dataset.id);
  if (!c) return;
  if (!d.nome.trim()) { toast('Informe o nome.'); return; }
  const planoAntes = { ...c.plano }, propAntes = c.plano.prop || 'clinica';
  const valorAntes = c.plano.tipo === 'sessao' ? c.plano.valor : 0;
  const statusAntes = c.status, servicoAntes = c.servicoId;
  Object.assign(c, { nome: d.nome.trim(), nomeSocial: d.nomeSocial.trim(), celular: d.celular, email: d.email, cpf: d.cpf, rg: d.rg, nascimento: d.nascimento, genero: d.genero, obs: d.obs, status: d.status, inicio: d.inicio, servicoId: d.servicoId, modalidade: d.modalidade, grupo: d.grupo });
  const desde = c.plano.tipo === 'mensal' && !novo ? c.plano.desde : (novo && d.inicio ? mesDe(d.inicio) : mesDe(hoje()));
  delete c.importado; // editado à mão: não some mais ao desfazer uma importação
  c.plano = { prop: d['plano.prop'], desde, tipo: d['plano.tipo'], valor: num(d['plano.valor']), vencimento: d['plano.vencimento'], diaVenc: d['plano.diaVenc'] === 'fim' ? 'fim' : Math.min(28, Math.max(1, parseInt(d['plano.diaVenc'], 10) || 10)), forma: d['plano.forma'] };
  for (const k of ['cep', 'cidade', 'uf', 'logradouro', 'numero', 'bairro', 'complemento']) c.endereco[k] = d['endereco.' + k];
  for (const k of ['naturalidade', 'escolaridade', 'profissao', 'contatoNome', 'contatoParentesco', 'contatoTelefone', 'origem', 'encaminhadoPor', 'cor']) c.adicionais[k] = d['ad.' + k];
  c.adicionais.tags = d['ad.tags'].split(',').map(t => t.trim()).filter(Boolean);
  c.responsavel = { ativo: d['resp.ativo'], nome: d['resp.nome'], parentesco: d['resp.parentesco'], cpf: d['resp.cpf'], celular: d['resp.celular'], email: d['resp.email'], cobranca: d['resp.cobranca'], lembretes: d['resp.lembretes'], outro: { nome: d['resp2.nome'].trim(), parentesco: d['resp2.parentesco'].trim(), cpf: d['resp2.cpf'].trim() } };
  if (novo) D.clientes.push(c);
  if (!novo && statusAntes === 'ativo' && c.status !== 'ativo') {
    const futuras = D.sessoes.filter(s => s.clienteId === c.id && s.data >= hoje() && aguardando(s) && !s.pagamentoId);
    if (futuras.length && confirma(`${nomeCliente(c)} deixou de ser ativo. Remover as ${futuras.length} sessões futuras agendadas e encerrar os horários fixos?`)) {
      D.series.filter(sr => sr.clienteId === c.id && !sr.encerrada).forEach(sr => encerrarSerie(sr.id, hoje()));
      D.sessoes = D.sessoes.filter(s => !futuras.includes(s) || temAnotacao(s));
    }
  }
  // Trocou o serviço: o horário fixo e as próximas sessões que usavam o anterior acompanham
  if (!novo && servicoAntes !== c.servicoId) {
    D.series.filter(sr => sr.clienteId === c.id && !sr.encerrada && sr.servicoId === servicoAntes).forEach(sr => { sr.servicoId = c.servicoId; });
    D.sessoes.filter(x => x.clienteId === c.id && x.data >= hoje() && aguardando(x) && !x.pagamentoId && x.servicoId === servicoAntes).forEach(x => { x.servicoId = c.servicoId; });
  }
  // Trocou o tipo de receita: as próximas acompanham; as que já passaram, só se a pessoa quiser
  if (!novo && propAntes !== c.plano.prop) {
    const ant = D.sessoes.filter(x => x.clienteId === c.id && !x.prop && x.valor > 0 && (x.data < hoje() || x.pagamentoId));
    const lancs = D.lancamentos.filter(l => l.clienteId === c.id && l.tipo === 'receita' && (l.prop || 'clinica') === propAntes);
    const antigos = lancs.filter(l => l.pagoEm || l.venc < hoje()), n = ant.length + antigos.length;
    const todas = n > 0 && confirma(`Mudar também as ${n} receitas antigas de ${nomeCliente(c)} de "${nomeTipo(propAntes)}" para "${nomeTipo(c.plano.prop)}"?\n\nCancelar muda só daqui para a frente.`);
    if (!todas) ant.forEach(x => { x.prop = propAntes; });
    lancs.forEach(l => { if (todas || (l.auto && !antigos.includes(l))) l.prop = c.plano.prop; });
  }
  // Mensalidade em aberto, deste mês em diante, acompanha o novo dia de vencimento
  if (c.plano.tipo === 'mensal') D.lancamentos.filter(l => l.auto && l.clienteId === c.id && !l.pagoEm && !l.manual && mesPacote(l) >= mesDe(hoje())).forEach(l => { l.venc = vencMensalidade(c.plano, mesPacote(l)); });
  // Trocou o valor do plano: as próximas sessões que seguiam o valor antigo acompanham.
  // As que tiveram o valor alterado à mão ficam como estão
  const valorAgora = c.plano.tipo === 'sessao' ? c.plano.valor : 0;
  if (!novo && valorAgora !== valorAntes) {
    D.sessoes.filter(s => s.clienteId === c.id && s.data >= hoje() && aguardando(s) && !s.pagamentoId && s.valor === valorAntes).forEach(s => { s.valor = valorAgora; });
    D.series.filter(sr => sr.clienteId === c.id && !sr.encerrada && sr.valor === valorAntes).forEach(sr => { sr.valor = valorAgora; });
  }
  if (!novo) {
    const mk = mesDe(hoje()), mes = nomeMes(mk), doMes = D.lancamentos.find(l => l.chave === chavePacote(c.id, mk));
    const aberto = doMes && !doMes.pagoEm && !doMes.cancelado ? doMes : null;
    if (planoAntes.tipo === 'mensal' && c.plano.tipo !== 'mensal' && aberto && confirma(`Cancelar o pacote de ${mes}, em aberto (${moedaBR(aberto.valor)})?\n\nSe não cancelar, ele continua a receber, junto com as sessões cobradas daqui para a frente.`)) aberto.cancelado = true;
    if (planoAntes.tipo === 'mensal' && c.plano.tipo === 'mensal' && aberto && c.plano.valor !== planoAntes.valor && aberto.valor === planoAntes.valor && confirma(`Mudar também o pacote de ${mes}, em aberto, de ${moedaBR(aberto.valor)} para ${moedaBR(c.plano.valor)}?\n\nCancelar muda só a partir do mês que vem.`)) aberto.valor = c.plano.valor;
    if (planoAntes.tipo !== 'mensal' && c.plano.tipo === 'mensal') {
      if (doMes?.cancelado) D.lancamentos = D.lancamentos.filter(l => l !== doMes);
      const avulsas = D.sessoes.filter(s => s.clienteId === c.id && mesDe(s.data) === mk && cobravel(s) && !s.pagamentoId);
      if (avulsas.length && confirma(`Há ${avulsas.length} ${avulsas.length === 1 ? 'sessão avulsa' : 'sessões avulsas'} de ${mes} em aberto (${moedaBR(somar(avulsas, s => s.valor))}). Incluir no pacote deste mês?\n\nSe não incluir, são cobradas além do pacote.`)) avulsas.forEach(s => { s.valor = 0; });
    }
  }
  salvar(novo ? 'Cliente cadastrado' : 'Cadastro atualizado', c.id);
  toast(novo ? 'Cliente cadastrado.' : 'Dados atualizados.');
  go('cliente', { id: c.id, aba: 'principal' });
};
ACT.excluirCliente = el => {
  const c = cliente(el.dataset.id); if (!c) return;
  const n = D.sessoes.filter(s => s.clienteId === c.id).length;
  if (!confirma(`Excluir ${nomeCliente(c)} e todo o histórico (${n} sessões, pagamentos, documentos, anamneses)?\n\nO CFP exige guardar o prontuário por no mínimo 5 anos. Para encerrar o acompanhamento, prefira mudar o status para "Alta".`)) return;
  if (!confirma('Tem certeza? Isso não pode ser desfeito.')) return;
  D.clientes = D.clientes.filter(x => x.id !== c.id);
  D.sessoes = D.sessoes.filter(s => s.clienteId !== c.id);
  D.series = D.series.filter(s => s.clienteId !== c.id);
  D.pagamentos = D.pagamentos.filter(p => p.clienteId !== c.id);
  D.lancamentos = D.lancamentos.filter(l => l.clienteId !== c.id);
  D.documentos = D.documentos.filter(x => x.clienteId !== c.id);
  D.anamneses = D.anamneses.filter(x => x.clienteId !== c.id);
  salvar('Cliente excluído');
  go('clientes');
};

// ------------------------------------------------------------
// Anamnese
// ------------------------------------------------------------
function abaAnamnese(c, p) {
  const lista = D.anamneses.filter(a => a.clienteId === c.id).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const atual = lista.find(a => a.id === p.anam) || lista[0];
  const topo = `<div class="toolbar"><button class="btn btn-primary" data-act="novaAnamnese" data-c="${c.id}">+ Novo formulário de anamnese</button>
    ${lista.length > 1 ? `<select class="pill-select" data-change="trocarAnamnese" data-c="${c.id}">${lista.map(a => opt(a.id, `${GRUPOS_ANAMNESE[a.grupo]} · ${dataBR(a.criadoEm.slice(0, 10))}`, atual.id)).join('')}</select>` : ''}
    <span class="grow"></span>${atual ? `<button class="btn" data-act="pdfAnamnese" data-id="${atual.id}">Gerar PDF</button><button class="btn btn-danger" data-act="excluirAnamnese" data-id="${atual.id}">Excluir</button>` : ''}</div>`;
  if (!atual) return topo + `<div class="card">${vazio('Nenhum formulário vinculado.', 'Clique em "Novo formulário de anamnese" para começar.')}</div>`;
  const modelo = D.config.anamnese[atual.grupo] || [];
  let qi = 0;
  return topo + `<div class="hint-box">Grupo: <b>${GRUPOS_ANAMNESE[atual.grupo]}</b>. Os modelos ficam em Configuração › Modelos de anamnese.</div>
  <form data-submit="salvarAnamnese" data-id="${atual.id}">
    ${modelo.map((sec, si) => `<details class="sec"${si < 2 ? ' open' : ''}><summary>${esc(sec.secao)}</summary><div class="in">
      ${sec.perguntas.map(q => { const k = `q${qi++}`; return campo(q, txa(k, atual.respostas[q] || '', 'rows="2" style="min-height:64px"')); }).join('')}
    </div></details>`).join('')}
    <div class="sticky-foot"><button class="btn btn-primary">Salvar anamnese</button></div>
  </form>`;
}
ACT.novaAnamnese = el => {
  const c = cliente(el.dataset.c);
  abrirFolha(() => ({
    title: 'Novo formulário de anamnese',
    body: `<p class="small muted">Escolha o grupo do modelo. Os dados do cadastro já ficam disponíveis na ficha.</p>
      <form data-submit="criarAnamnese" data-c="${c.id}" id="f-anam">${campo('Grupo de anamnese', `<select name="grupo">${opts(Object.entries(GRUPOS_ANAMNESE), c.grupo)}</select>`, true)}</form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-anam">Criar</button>`,
  }));
};
SUBMIT.criarAnamnese = (f, d) => {
  const a = { id: uid(), clienteId: f.dataset.c, grupo: d.grupo, respostas: {}, criadoEm: new Date().toISOString() };
  D.anamneses.push(a); fecharFolha();
  salvar('Anamnese criada', a.clienteId);
  go('cliente', { id: a.clienteId, aba: 'anamnese', anam: a.id });
};
CHANGE.trocarAnamnese = el => go('cliente', { id: el.dataset.c, aba: 'anamnese', anam: el.value });
SUBMIT.salvarAnamnese = (f, d) => {
  const a = D.anamneses.find(x => x.id === f.dataset.id); if (!a) return;
  const modelo = D.config.anamnese[a.grupo] || [];
  let qi = 0;
  modelo.forEach(sec => sec.perguntas.forEach(q => { a.respostas[q] = d[`q${qi++}`] || ''; }));
  a.editadoEm = new Date().toISOString();
  salvar('Anamnese atualizada', a.clienteId); toast('Anamnese salva.');
};
ACT.excluirAnamnese = el => {
  const a = D.anamneses.find(x => x.id === el.dataset.id); if (!a || !confirma('Excluir este formulário de anamnese?')) return;
  D.anamneses = D.anamneses.filter(x => x.id !== a.id); salvar('Anamnese excluída', a.clienteId);
};
ACT.pdfAnamnese = el => {
  const a = D.anamneses.find(x => x.id === el.dataset.id), c = cliente(a.clienteId);
  const clausulas = [];
  (D.config.anamnese[a.grupo] || []).forEach(sec => {
    const linhas = sec.perguntas.filter(q => (a.respostas[q] || '').trim()).map(q => `${q}: ${a.respostas[q].trim()}`);
    if (linhas.length) clausulas.push({ titulo: sec.secao, texto: linhas.join('\n') });
  });
  abrirDoc({ shell: 'letterhead', cor: 'branco', titulo: 'Anamnese', subtitulo: `${c.nome}${c.nascimento ? ' · nascimento ' + dataBR(c.nascimento) : ''} · ${GRUPOS_ANAMNESE[a.grupo]}`, clausulas: clausulas.length ? clausulas : [{ titulo: 'Sem respostas', texto: 'Formulário ainda não preenchido.' }], localData: localData(), assinaturas: assinaturaProf() });
};

// ------------------------------------------------------------
// Sessões (Sessões · Acompanhamento clínico · Prontuário psicológico)
// ------------------------------------------------------------
function abaSessoes(c, p) {
  const sub = p.sub || 'lista';
  const nav = subnav([['lista', 'Sessões'], ['acomp', 'Acompanhamento clínico'], ['prontuario', 'Prontuário psicológico']], sub, 'subSessoes', `data-id="${c.id}"`);
  if (sub === 'acomp') {
    const a = c.acomp;
    return nav + `<div class="hint-box">Informações que o CFP pede no registro documental. Elas entram no Prontuário psicológico junto com as fichas de evolução.</div>
    <form data-submit="salvarAcomp" data-id="${c.id}">
      ${[['demanda', 'Avaliação da demanda (queixa do paciente)'], ['objetivos', 'Definição dos objetivos do trabalho'], ['diagnostico', 'Hipótese diagnóstica (opcional)'], ['encerramento', 'Registro de encerramento']].map(([k, l]) => `<details class="sec" open><summary>${l}</summary><div class="in">${txa(k, a[k], 'class="tall"')}</div></details>`).join('')}
      <div class="sticky-foot"><button class="btn btn-primary">Salvar</button></div></form>`;
  }
  if (sub === 'prontuario') {
    const ss = sessoesDo(c.id).filter(realizada);
    const semFicha = ss.filter(s => !(s.campos.evolucao || '').trim()).length;
    const exigidos = ['demanda', 'objetivos'].filter(k => (c.acomp[k] || '').trim()).length + (ss.length && !semFicha ? 1 : 0);
    return nav + `<div class="card">
      <div class="card-h"><h2>Informações requeridas pelo CFP</h2>${badge(`${Math.round(exigidos / 3 * 100)}% preenchido`, exigidos === 3 ? 'ok' : 'warn')}</div>
      <p class="small">${c.acomp.demanda ? '✓' : '○'} Avaliação da demanda &nbsp; ${c.acomp.objetivos ? '✓' : '○'} Objetivos &nbsp; ${ss.length && !semFicha ? '✓' : '○'} Evolução em todas as sessões realizadas ${semFicha ? `(${semFicha} sem ficha)` : ''} &nbsp; ${c.acomp.encerramento ? '✓' : '○'} Encerramento (na alta)</p>
      <form data-submit="gerarProntuario" data-id="${c.id}">
        <div class="cols">${campo('De', inp('de', c.inicio || (ss[0]?.data || ''), 'type="date"'))}${campo('Até', inp('ate', hoje(), 'type="date"'))}</div>
        ${chk('listaPresencas', true, 'Listagem das sessões realizadas')}
        ${chk('faltas', true, 'Incluir faltas e cancelamentos, com motivos')}
        ${chk('campoFixo', false, 'Incluir o campo fixo')}
        ${chk('responsavel', c.responsavel.ativo, 'Incluir nome e CPF do responsável')}
        ${chk('assinatura', true, 'Campo para assinatura do profissional')}
        <p class="tiny">As anotações privadas da sessão nunca entram no prontuário. Só a "Ficha de evolução".</p>
        <div class="sheet-foot"><button class="btn btn-primary">Gerar prontuário em PDF</button></div>
      </form></div>`;
  }
  const ss = sessoesDo(c.id);
  const futuras = ss.filter(s => s.data >= hoje());
  const antigas = ss.filter(s => s.data < hoje()).reverse();
  const series = D.series.filter(sr => sr.clienteId === c.id && !sr.encerrada);
  return nav + `<div class="toolbar">
      <button class="btn btn-primary" data-act="agendar" data-c="${c.id}">+ Agendar novo horário</button>
      <button class="btn" data-act="recorrencias" data-c="${c.id}">Editar horários e recorrência${series.length ? ` (${series.length})` : ''}</button>
      <button class="btn" data-act="opcoesSessoes" data-c="${c.id}">⚙ Opções</button>
    </div>
    <div class="card"><div class="card-h"><h2>Sessões futuras</h2><span class="tiny">${futuras.length}</span></div>${futuras.length ? futuras.slice(0, 12).map(s => linhaSessao(s, { mostrarData: true, mostrarNome: false })).join('') : vazio('Nenhuma sessão futura.')}</div>
    <div class="card" style="margin-top:14px"><div class="card-h"><h2>Sessões antigas</h2><span class="tiny">${antigas.length}</span></div>
      ${antigas.length ? antigas.map(s => linhaSessao(s, { mostrarData: true, mostrarNome: false, excluir: true }) + ((s.campos.evolucao || '').trim() ? `<div class="tiny" style="padding:0 0 8px 58px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><b>Ficha de evolução:</b> ${sens(s.campos.evolucao.slice(0, 140))}</div>` : '')).join('') : vazio('Ainda não há sessões passadas.')}</div>`;
}
ACT.subSessoes = el => go('cliente', { id: el.dataset.id, aba: 'sessoes', sub: el.dataset.k });
SUBMIT.salvarAcomp = (f, d) => { const c = cliente(f.dataset.id); Object.assign(c.acomp, d); delete c.importado; salvar('Acompanhamento clínico atualizado', c.id); toast('Salvo.'); };
SUBMIT.gerarProntuario = (f, d) => abrirDoc(montarProntuario(cliente(f.dataset.id), d));

ACT.recorrencias = el => {
  const c = cliente(el.dataset.c);
  abrirFolha(() => {
    const series = D.series.filter(sr => sr.clienteId === c.id && !sr.encerrada);
    return {
      title: 'Horários e recorrência',
      body: series.length ? series.map(sr => `<div class="row"><div class="main"><div class="t">${esc(DIAS[diaSemana(sr.proxima)])}, ${esc(sr.inicio)}–${esc(sr.fim)}</div>
        <div class="s">${{ semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal' }[sr.freq]} · ${sr.modalidade === 'online' ? 'online' : 'presencial'} · ${sr.termino.tipo === 'nunca' ? 'sem data de término' : sr.termino.tipo === 'apos' ? `termina após ${sr.termino.n} sessões` : `termina em ${dataBR(sr.termino.data)}`}</div></div>
        <button class="btn btn-sm btn-danger" data-act="encerrarSerie" data-id="${sr.id}">Encerrar</button></div>`).join('') + `<p class="tiny">Encerrar remove as sessões futuras ainda não atendidas, não pagas e sem anotação. Para mudar o horário, encerre e agende o novo.</p>`
        : vazio('Nenhum horário fixo.', 'Use "Agendar" com recorrência para criar um.'),
      foot: `<button class="btn btn-primary" data-act="agendar" data-c="${c.id}">+ Novo horário fixo</button>`,
    };
  });
};
ACT.encerrarSerie = el => abrirFolha(() => ({
  title: 'Encerrar horário fixo',
  body: `<form data-submit="confirmarEncerrar" data-id="${el.dataset.id}" id="f-enc">${campo('A partir de qual data?', inp('data', hoje(), 'type="date" required'), true)}<p class="tiny">Saem da agenda as sessões dessa data em diante que ainda não aconteceram, não foram pagas e não têm anotação.</p></form>`,
  foot: '<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-enc">Encerrar</button>',
}));
SUBMIT.confirmarEncerrar = (f, d) => {
  const sr = D.series.find(x => x.id === f.dataset.id), n = encerrarSerie(sr.id, d.data);
  fecharFolha();
  salvar('Recorrência encerrada', sr.clienteId); desenharFolha();
  toast(`Horário encerrado. ${n} ${n === 1 ? 'sessão futura removida' : 'sessões futuras removidas'}.`);
};
ACT.opcoesSessoes = el => {
  const c = cliente(el.dataset.c);
  abrirFolha(() => ({
    title: 'Opções',
    body: `<div class="radio-list">
      <label data-act="reciboSessoes" data-c="${c.id}"><span>🧾</span><span>Gerar recibo de sessões<small>Escolha sessões pagas para somar num recibo.</small></span></label>
      <label data-act="comprovanteSessoes" data-c="${c.id}"><span>📄</span><span>Gerar comprovante de sessões realizadas<small>Lista de datas de comparecimento num período.</small></span></label>
      <label data-act="pagar" data-c="${c.id}"><span>$</span><span>Registrar pagamento<small>Baixa manual de sessões em aberto.</small></span></label>
      <label data-act="exportarSessoes" data-c="${c.id}"><span>⬇</span><span>Exportar lista de sessões (CSV)</span></label>
    </div>`,
  }));
};
ACT.exportarSessoes = el => {
  const c = cliente(el.dataset.c);
  const linhas = [['Data', 'Início', 'Fim', 'Situação', 'Modalidade', 'Valor', 'Pago em', 'Motivo']];
  sessoesDo(c.id).forEach(s => linhas.push([dataBR(s.data), s.inicio, s.fim, SIT[s.situacao].l, s.modalidade, cobravel(s) ? s.valor : 0, s.pagamentoId ? dataBR(pagamento(s.pagamentoId)?.data) : '', s.motivo]));
  baixarArquivo(`sessoes-${normTxt(c.nome).replace(/\s+/g, '-')}.csv`, csv(linhas), 'text/csv');
};

// ------------------------------------------------------------
// Financeiro do cliente
// ------------------------------------------------------------
function abaFinanceiroCliente(c) {
  const itens = itensReceita().filter(it => it.clienteId === c.id).sort((a, b) => b.venc.localeCompare(a.venc));
  const pagos = itens.filter(it => it.pagoEm), abertos = itens.filter(it => !it.pagoEm);
  const pgs = D.pagamentos.filter(p => p.clienteId === c.id).sort((a, b) => b.data.localeCompare(a.data));
  return `<div class="stats">
      <div class="stat"><div class="k">Total previsto</div><div class="v">${moeda(somar(itens, x => x.valor))}</div></div>
      <div class="stat ok"><div class="k">Receitas pagas</div><div class="v">${moeda(somar(pagos, x => x.valor))}</div></div>
      <div class="stat warn"><div class="k">Não pagas</div><div class="v">${moeda(somar(abertos, x => x.valor))}</div><div class="x">${moeda(somar(abertos.filter(x => x.venc < hoje()), x => x.valor))} vencido</div></div>
    </div>
    <div class="hint-box">Plano: <b>${{ sessao: 'por sessão', mensal: 'pacote mensal', isento: 'isento' }[c.plano.tipo]}</b>${c.plano.tipo !== 'isento' ? ` · ${moeda(c.plano.valor)}` : ''}. Para alterar, use a aba Cadastro.</div>
    <div class="card"><div class="card-h"><h2>Em aberto</h2>${abertos.length ? `<button class="btn btn-sm btn-primary" data-act="pagar" data-c="${c.id}">Pagar</button>` : ''}</div>
      ${abertos.length ? `<div class="table-wrap"><table><thead><tr><th>Situação</th><th>Descrição</th><th>Vencimento</th><th class="num">Valor</th></tr></thead><tbody>
      ${abertos.map(it => `<tr><td>${it.venc < hoje() ? badge('Em atraso', 'bad') : badge('Não pago', 'warn')}</td><td>${esc(it.desc)}</td><td>${dataBR(it.venc)}</td><td class="num">${moeda(it.valor)}</td></tr>`).join('')}</tbody></table></div>` : vazio('Nada em aberto.')}
    </div>
    <div class="card" style="margin-top:14px"><div class="card-h"><h2>Pagamentos registrados</h2></div>
      ${pgs.length ? pgs.map(pg => `<div class="row"><div class="main" data-act="verPagamento" data-id="${pg.id}"><div class="t">${dataBR(pg.data)} · ${esc(forma(pg.formaId)?.nome || '—')}</div><div class="s">${pg.sessaoIds.length ? `${pg.sessaoIds.length} sessão(ões)` : ''} ${pg.lancIds.length ? `${pg.lancIds.length} lançamento(s)` : ''} ${pg.isento ? badge('Isento') : ''} ${pg.recibo === 'manual' ? badge('Recibo', 'acc') : pg.recibo === 'rs' ? badge(pg.rs === 'emitido' ? 'Receita Saúde emitido' : 'Receita Saúde pendente', pg.rs === 'emitido' ? 'ok' : 'warn') : ''}</div></div><span class="val">${moeda(pg.valor)}</span></div>`).join('') : vazio('Nenhum pagamento ainda.')}
    </div>`;
}
