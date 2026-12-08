'use strict';
// Financeiro: Painel · Receitas · Despesas · Extrato · Fluxo de caixa ·
// Receita Saúde; "Efetuar pagamento" (baixa manual + recibo) e lançamentos.

const ABAS_FIN = [['painel', 'Painel financeiro'], ['receitas', 'Receitas'], ['despesas', 'Despesas'], ['extrato', 'Extrato'], ['fluxo', 'Fluxo de caixa'], ['rs', 'Receita Saúde']];

VIEWS.financeiro = p => {
  const aba = p.aba || 'painel';
  const mk = p.mes || mesDe(hoje());
  const per = `<div class="datenav"><button class="round" ${rotaAttr('financeiro', { ...p, mes: addMesKey(mk, -1) })}>‹</button><span class="lbl">${esc(nomeMes(mk))}</span><button class="round" ${rotaAttr('financeiro', { ...p, mes: addMesKey(mk, 1) })}>›</button></div>`;
  const corpo = { painel: finPainel, receitas: finReceitas, despesas: finDespesas, extrato: finExtrato, fluxo: finFluxo, rs: finRS }[aba](mk, p);
  return pageHead('Financeiro', '', aba === 'fluxo' ? '' : per) + subnav(ABAS_FIN, aba, 'abaFin') + corpo;
};
ACT.abaFin = el => go('financeiro', { ...ROTA.p, aba: el.dataset.k });

const nomeItem = it => it.clienteId ? sens(nomeV(cliente(it.clienteId))) : '—';

function finPainel(mk) {
  const rec = itensReceita().filter(it => noPeriodo(it, mk));
  const des = despesas().filter(l => (l.pagoEm ? mesDe(l.pagoEm) : mesDe(l.venc)) === mk);
  const rp = somar(rec.filter(x => x.pagoEm), x => x.valor), rn = somar(rec.filter(x => !x.pagoEm), x => x.valor);
  const dp = somar(des.filter(x => x.pagoEm), x => x.valor), dn = somar(des.filter(x => !x.pagoEm), x => x.valor);
  const recAtr = itensReceita().filter(it => !it.pagoEm && it.venc < hoje() && mesDe(it.venc) <= mk).sort((a, b) => a.venc.localeCompare(b.venc));
  const desAtr = despesas().filter(l => !l.pagoEm && l.venc < hoje() && mesDe(l.venc) <= mk);
  const fl = fluxoAno(mk.slice(0, 4), 'caixa');
  const max = Math.max(1, ...fl.map(m => Math.max(m.recebidas + m.receber, m.pagas + m.pagar)));
  return `<div class="stats">
    <div class="stat acc"><div class="k">Total previsto</div><div class="v">${moeda(rp + rn - dp - dn)}</div><div class="x">Resultado atual: ${moeda(rp - dp)}</div></div>
    <div class="stat ok"><div class="k">Receitas previstas</div><div class="v">${moeda(rp + rn)}</div><div class="x">Pago ${moeda(rp)} · não pago ${moeda(rn)}</div></div>
    <div class="stat bad"><div class="k">Despesas previstas</div><div class="v">${moeda(dp + dn)}</div><div class="x">Pago ${moeda(dp)} · não pago ${moeda(dn)}</div></div>
  </div>
  <div class="grid c2">
    <div class="card"><div class="card-h"><h2>Receitas atrasadas</h2></div>${recAtr.length ? recAtr.slice(0, 8).map(it => `<div class="row"><div class="main" data-act="pagar" data-c="${it.clienteId || ''}"><div class="t">${nomeItem(it)}</div><div class="s">${esc(it.desc)} · venceu ${dataBR(it.venc)}</div></div><span class="val">${moeda(it.valor)}</span></div>`).join('') : vazio('Tudo certo!', 'Nenhuma receita atrasada.')}</div>
    <div class="card"><div class="card-h"><h2>Despesas atrasadas</h2></div>${desAtr.length ? desAtr.map(l => linhaLanc(l)).join('') : vazio('Tudo certo!', 'Nenhuma despesa atrasada.')}</div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>${mk.slice(0, 4)} mês a mês</h2></div>
    <div class="bars">${fl.map(m => `<div class="col"><div class="pair"><div class="b in" style="height:${(m.recebidas + m.receber) / max * 100}%" title="Receitas ${moedaBR(m.recebidas + m.receber)}"></div><div class="b out" style="height:${(m.pagas + m.pagar) / max * 100}%" title="Despesas ${moedaBR(m.pagas + m.pagar)}"></div></div><span class="lbl">${MESES_C[+m.mk.slice(5) - 1]}</span></div>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--ok)"></i>Receitas</span><span><i style="background:var(--danger)"></i>Despesas</span></div></div>`;
}

// Um botão por tipo, com o total de cada um; tocar filtra a lista
function chipsTipo(itens, p, atual) {
  const tot = {}; itens.forEach(x => { const k = x.prop || 'clinica'; tot[k] = (tot[k] || 0) + x.valor; });
  const ids = D.config.tipos.filter(t => !t.arquivado || tot[t.id]).map(t => t.id);
  return `<div class="chips" style="margin-bottom:14px">${['todas', ...ids].map(k => `<button class="chip${atual === k ? ' on' : ''}" ${rotaAttr('financeiro', { ...p, prop: k })}>${k === 'todas' ? 'Todos os tipos' : esc(nomeTipo(k))}<span class="n">${moeda(k === 'todas' ? somar(itens, x => x.valor) : tot[k] || 0)}</span></button>`).join('')}</div>`;
}
// As sessões que o pacote do mês cobre
function textoPacote(l) {
  if (!l.auto) return '';
  const ss = sessoesDoPacote(l.clienteId, mesPacote(l));
  return `<br><span class="tiny">${ss.length ? `${ss.length} ${ss.length === 1 ? 'sessão' : 'sessões'}: ${juntarE(ss.map(s => dataCurta(s.data)))}` : 'nenhuma sessão marcada neste mês'}</span>`;
}
const propAtual = p => (p.prop && p.prop !== 'todas' && tipoFin(p.prop) ? p.prop : 'todas');
// Alterar: paga pelo "Pagar" edita o pagamento; sessão edita a sessão; o resto, o lançamento
const attrEditarReceita = it => (it.ref.pagamentoId ? `data-act="editarPagamento" data-id="${it.ref.pagamentoId}"` : it.k === 'sessao' ? `data-act="editarSessao" data-id="${it.id}"` : `data-act="editarLanc" data-id="${it.id}"`);
function finReceitas(mk, p) {
  const sit = p.sit || 'todas', prop = propAtual(p);
  const doMes = itensReceita().filter(it => noPeriodo(it, mk));
  const todos = doMes.filter(it => prop === 'todas' || it.prop === prop);
  const itens = todos.filter(it => sit === 'todas' || (sit === 'pago' ? it.pagoEm : !it.pagoEm)).sort((a, b) => (a.pagoEm || a.venc).localeCompare(b.pagoEm || b.venc));
  return `<div class="toolbar"><button class="btn btn-primary" data-act="novoLanc" data-tipo="receita"${prop !== 'todas' ? ` data-prop="${esc(prop)}"` : ''}>+ Adicionar receita</button><button class="btn" data-act="exportarReceitas" data-mes="${mk}">⬇ Excel (CSV)</button><span class="grow"></span>
    <select class="pill-select" data-change="filtroFin">${opts([['todas', 'Situação: todas'], ['pago', 'Pagas'], ['aberto', 'Não pagas']], sit)}</select></div>
  ${chipsTipo(doMes, p, prop)}
  <div class="stats"><div class="stat"><div class="k">Total previsto</div><div class="v">${moeda(somar(todos, x => x.valor))}</div></div>
    <div class="stat ok"><div class="k">Receitas pagas</div><div class="v">${moeda(somar(todos.filter(x => x.pagoEm), x => x.valor))}</div></div>
    <div class="stat warn"><div class="k">Receitas não pagas</div><div class="v">${moeda(somar(todos.filter(x => !x.pagoEm), x => x.valor))}</div></div></div>
  <div class="hint-box">Aqui entram as receitas <b>pagas em ${esc(nomeMes(mk))}</b> e as <b>não pagas com vencimento em ${esc(nomeMes(mk))}</b>. Sessões agendadas e pacotes mensais já aparecem como receita prevista, inclusive nos próximos meses.</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Situação</th><th>Descrição</th><th>Cliente</th><th>Tipo</th><th>Vencimento</th><th class="num">Valor</th><th></th></tr></thead><tbody>
  ${itens.length ? itens.map(it => `<tr><td>${it.pagoEm ? badge('Pago', 'ok') : it.venc < hoje() ? badge('Atrasado', 'bad') : badge('Não pago', 'warn')}</td><td>${esc(it.desc)}${it.k === 'lanc' ? ` <span class="tiny">${it.ref.auto ? '' : esc(categoria(it.ref.categoriaId)?.nome || '')}</span>${textoPacote(it.ref)}` : ''}</td><td>${nomeItem(it)}</td><td>${badge(nomeTipo(it.prop), it.prop === 'clinica' ? '' : 'info')}</td><td>${dataBR(it.venc)}</td><td class="num">${moeda(it.valor)}</td>
    <td>${!it.pagoEm && it.clienteId ? `<button class="btn btn-sm btn-primary" data-act="pagar" data-c="${it.clienteId}" data-${it.k === 'sessao' ? 's' : 'l'}="${it.id}">Pagar</button> ` : ''}${it.ref.pagamentoId ? `<button class="btn btn-sm" data-act="verPagamento" data-id="${it.ref.pagamentoId}">Ver</button> ` : ''}<button class="btn btn-sm" ${attrEditarReceita(it)}>Editar</button></td></tr>`).join('') : `<tr><td colspan="7">${vazio('Nenhuma receita no período.')}</td></tr>`}
  </tbody></table></div></div>`;
}
CHANGE.filtroFin = el => go('financeiro', { ...ROTA.p, sit: el.value });
ACT.exportarReceitas = el => {
  const mk = el.dataset.mes;
  const linhas = [['Situação', 'Descrição', 'Cliente', 'Tipo', 'Vencimento', 'Pago em', 'Valor']];
  itensReceita().filter(it => noPeriodo(it, mk)).forEach(it => linhas.push([it.pagoEm ? 'Pago' : 'Não pago', it.desc, it.clienteId ? nomeCliente(cliente(it.clienteId)) : '', nomeTipo(it.prop), dataBR(it.venc), dataBR(it.pagoEm), String(it.valor).replace('.', ',')]));
  baixarArquivo(`receitas-${mk}.csv`, csv(linhas), 'text/csv');
};

function linhaLanc(l) {
  return `<div class="row"><label class="cb" style="margin:0" title="Marcar como pago"><input type="checkbox" data-change="lancPago" data-id="${l.id}"${l.pagoEm ? ' checked' : ''}></label>
    <div class="main" data-act="editarLanc" data-id="${l.id}"><div class="t">${esc(l.descricao || categoria(l.categoriaId)?.nome || 'Lançamento')}</div>
    <div class="s">${esc(categoria(l.categoriaId)?.nome || '')} · ${badge(nomeTipo(l.prop), (l.prop || 'clinica') === 'clinica' ? '' : 'info')} · ${l.pagoEm ? `pago em ${dataBR(l.pagoEm)}` : `vence ${dataBR(l.venc)}`} ${!l.pagoEm && l.venc < hoje() ? badge('Atrasada', 'bad') : ''}</div></div>
    <span class="val">${moeda(l.valor)}</span></div>`;
}
function finDespesas(mk, p) {
  const prop = propAtual(p);
  const doMes = despesas().filter(l => (l.pagoEm ? mesDe(l.pagoEm) : mesDe(l.venc)) === mk);
  const lista = doMes.filter(l => prop === 'todas' || (l.prop || 'clinica') === prop).sort((a, b) => (a.pagoEm || a.venc).localeCompare(b.pagoEm || b.venc));
  return `<div class="toolbar"><button class="btn btn-primary" data-act="novoLanc" data-tipo="despesa"${prop !== 'todas' ? ` data-prop="${esc(prop)}"` : ''}>+ Adicionar despesa</button></div>
  ${chipsTipo(doMes, p, prop)}
  <div class="stats"><div class="stat"><div class="k">Despesas previstas</div><div class="v">${moeda(somar(lista, x => x.valor))}</div></div>
    <div class="stat ok"><div class="k">Pagas</div><div class="v">${moeda(somar(lista.filter(x => x.pagoEm), x => x.valor))}</div></div>
    <div class="stat warn"><div class="k">A pagar</div><div class="v">${moeda(somar(lista.filter(x => !x.pagoEm), x => x.valor))}</div></div></div>
  <div class="card">${lista.length ? lista.map(linhaLanc).join('') : vazio('Nenhuma despesa no período.')}</div>`;
}
CHANGE.lancPago = el => { const l = D.lancamentos.find(x => x.id === el.dataset.id); l.pagoEm = el.checked ? (l.venc <= hoje() ? l.venc : hoje()) : null; salvar(el.checked ? 'Lançamento pago' : 'Pagamento de lançamento desfeito'); };

function finExtrato(mk) {
  const pgs = D.pagamentos.filter(p => mesDe(p.data) === mk && p.valor > 0).map(p => ({ data: p.data, tipo: 'Receita', desc: `${p.sessaoIds.length ? `Sessões: ${p.sessaoIds.map(id => sessao(id)).filter(Boolean).map(s => dataCurta(s.data)).join(', ')}` : ''}${p.lancIds.map(id => D.lancamentos.find(l => l.id === id)?.descricao).filter(Boolean).join(', ')}`, cliente: p.clienteId, valor: p.valor, id: p.id }));
  const lancs = D.lancamentos.filter(l => l.pagoEm && !l.pagamentoId && mesDe(l.pagoEm) === mk && l.valor > 0).map(l => ({ data: l.pagoEm, tipo: l.tipo === 'receita' ? 'Receita' : 'Despesa', desc: l.descricao || categoria(l.categoriaId)?.nome, cliente: l.clienteId, valor: l.tipo === 'receita' ? l.valor : -l.valor, lanc: l.id }));
  const todos = [...pgs, ...lancs].sort((a, b) => a.data.localeCompare(b.data));
  const rec = somar(todos.filter(x => x.valor > 0), x => x.valor), des = -somar(todos.filter(x => x.valor < 0), x => x.valor);
  return `<div class="stats"><div class="stat acc"><div class="k">Saldo do período</div><div class="v">${moeda(rec - des)}</div></div><div class="stat ok"><div class="k">Receitas pagas</div><div class="v">${moeda(rec)}</div></div><div class="stat bad"><div class="k">Despesas pagas</div><div class="v">${moeda(des)}</div></div></div>
  <div class="hint-box">Só o que tem <b>data de pagamento</b> dentro de ${esc(nomeMes(mk))}.</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Data</th><th>Razão</th><th>Descrição</th><th>Cliente</th><th class="num">Valor</th></tr></thead><tbody>
  ${todos.length ? todos.map(x => `<tr class="click" ${x.id ? `data-act="verPagamento" data-id="${x.id}"` : `data-act="editarLanc" data-id="${x.lanc}"`}><td>${dataBR(x.data)}</td><td>${badge(x.tipo, x.valor > 0 ? 'ok' : 'bad')}</td><td class="wrap">${esc(x.desc)}</td><td>${x.cliente ? sens(nomeV(cliente(x.cliente))) : '—'}</td><td class="num" style="color:${x.valor > 0 ? 'var(--ok)' : 'var(--danger)'}">${x.valor > 0 ? '+' : '−'}${moeda(Math.abs(x.valor))}</td></tr>`).join('') : `<tr><td colspan="5">${vazio('Nenhum pagamento no período.')}</td></tr>`}
  </tbody></table></div></div>`;
}

function finFluxo(mk, p) {
  const ano = p.ano || mk.slice(0, 4);
  const modo = p.modo || 'caixa';
  const fl = fluxoAno(ano, modo);
  const tot = k => somar(fl, m => m[k]);
  const c = v => (v ? moeda(v) : '—');
  return `<div class="toolbar"><div class="datenav"><button class="round" ${rotaAttr('financeiro', { ...p, ano: String(+ano - 1) })}>‹</button><span class="lbl">${ano}</span><button class="round" ${rotaAttr('financeiro', { ...p, ano: String(+ano + 1) })}>›</button></div><span class="grow"></span>
    <div class="seg">${[['caixa', 'Caixa'], ['competencia', 'Competência']].map(([k, l]) => `<button class="${modo === k ? 'on' : ''}" ${rotaAttr('financeiro', { ...p, modo: k })}>${l}</button>`).join('')}</div></div>
  <div class="hint-box">${modo === 'caixa' ? '<b>Caixa</b>: cada valor entra no mês em que o dinheiro fica disponível (data do pagamento + prazo de recebimento da forma, ex.: cartão de crédito em 30 dias).' : '<b>Competência</b>: cada receita entra no mês da sessão, paga ou não; despesas pelo vencimento.'} O resultado não é saldo bancário.</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Mês</th><th class="num">Recebidas</th><th class="num">A receber</th><th class="num">Total receitas</th><th class="num">Despesas pagas</th><th class="num">A pagar</th><th class="num">Total despesas</th><th class="num">Resultado</th></tr></thead><tbody>
  ${fl.map(m => { const r = m.recebidas + m.receber, d = m.pagas + m.pagar; return `<tr><td style="text-transform:capitalize">${MESES[+m.mk.slice(5) - 1]}</td><td class="num">${c(m.recebidas)}</td><td class="num">${c(m.receber)}</td><td class="num"><b>${c(r)}</b></td><td class="num">${c(m.pagas)}</td><td class="num">${c(m.pagar)}</td><td class="num"><b>${c(d)}</b></td><td class="num" style="color:${r - d >= 0 ? 'var(--ok)' : 'var(--danger)'}"><b>${moeda(r - d)}</b></td></tr>`; }).join('')}
  </tbody><tfoot><tr><td>Total</td><td class="num">${moeda(tot('recebidas'))}</td><td class="num">${moeda(tot('receber'))}</td><td class="num">${moeda(tot('recebidas') + tot('receber'))}</td><td class="num">${moeda(tot('pagas'))}</td><td class="num">${moeda(tot('pagar'))}</td><td class="num">${moeda(tot('pagas') + tot('pagar'))}</td><td class="num">${moeda(tot('recebidas') + tot('receber') - tot('pagas') - tot('pagar'))}</td></tr></tfoot></table></div></div>`;
}

// ------------------------------------------------------------
// Receita Saúde (lista para emitir no app da Receita)
// ------------------------------------------------------------
function finRS(mk, p) {
  const st = p.st || 'todos';
  const lista = D.pagamentos.filter(pg => pg.recibo === 'rs' && mesDe(pg.data) === mk && (st === 'todos' || pg.rs === st)).sort((a, b) => a.data.localeCompare(b.data));
  const pend = D.pagamentos.filter(pg => pg.recibo === 'rs' && pg.rs !== 'emitido').length;
  return `<div class="hint-box">Pagamentos marcados com recibo <b>Receita Saúde</b>. A emissão é feita por você no app Receita Saúde (gov.br); aqui ficam os dados prontos para copiar e o controle de "emitido". Recibos de valor zero ou com data futura não podem ser emitidos lá.</div>
  <div class="toolbar"><div class="chips">${[['todos', 'Todos'], ['pendente', 'Não emitidos'], ['emitido', 'Emitidos']].map(([k, l]) => `<button class="chip${st === k ? ' on' : ''}" ${rotaAttr('financeiro', { ...p, st: k })}>${l}</button>`).join('')}</div><span class="grow"></span>${pend ? badge(`${pend} pendente(s) no total`, 'warn') : ''}</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Pagamento</th><th>Referente a</th><th>Pagador</th><th>Recibo</th><th class="num">Valor</th><th></th></tr></thead><tbody>
  ${lista.length ? lista.map(pg => { const c = cliente(pg.clienteId); const pag = pagadorDe(c); return `<tr><td>${sens(nomeV(c))}</td><td>${dataBR(pg.data)}</td><td>${pg.sessaoIds.length} sessão(ões) · ${esc(servico(sessao(pg.sessaoIds[0])?.servicoId)?.nome || 'Psicoterapia')}</td><td class="sens">${esc(pag.nome)}<br><span class="tiny">${esc(pag.cpf || 'CPF não cadastrado')}</span></td>
    <td>${pg.rs === 'emitido' ? badge('Emitido', 'ok') : badge('Não emitido', 'warn')}</td><td class="num">${moeda(pg.valor)}</td>
    <td><button class="btn btn-sm" data-act="copiarRS" data-id="${pg.id}">Copiar dados</button> <button class="btn btn-sm${pg.rs === 'emitido' ? '' : ' btn-primary'}" data-act="marcarRS" data-id="${pg.id}">${pg.rs === 'emitido' ? 'Desfazer' : 'Marcar emitido'}</button></td></tr>`; }).join('') : `<tr><td colspan="7">${vazio('Nenhum pagamento com recibo Receita Saúde neste mês.')}</td></tr>`}
  </tbody></table></div></div>`;
}
ACT.copiarRS = el => {
  const pg = pagamento(el.dataset.id), c = cliente(pg.clienteId), pag = pagadorDe(c);
  const datas = pg.sessaoIds.map(id => sessao(id)).filter(Boolean).map(s => dataBR(s.data)).join(', ');
  const txt = `Pagador: ${pag.nome} — CPF ${pag.cpf || '(sem CPF)'}\nBeneficiário: ${c.nome} — CPF ${c.cpf || '(sem CPF)'}\nValor: ${moedaBR(pg.valor)}\nData do pagamento: ${dataBR(pg.data)}\nServiço: ${servicosTxt(pg.sessaoIds.map(sessao).filter(Boolean))}, sessões em ${datas}`;
  navigator.clipboard?.writeText(txt).then(() => toast('Dados copiados.'), () => { prompt('Copie os dados:', txt); });
};
ACT.marcarRS = el => { const pg = pagamento(el.dataset.id); pg.rs = pg.rs === 'emitido' ? 'pendente' : 'emitido'; salvar(pg.rs === 'emitido' ? 'Receita Saúde marcado como emitido' : 'Receita Saúde desmarcado', pg.clienteId); };

// ------------------------------------------------------------
// Efetuar pagamento (baixa manual)
// ------------------------------------------------------------
ACT.pagar = el => {
  let cid = el.dataset.c;
  if (!cid) { toast('Escolha um cliente na lista.'); return; }
  const pre = [el.dataset.s, el.dataset.l].filter(Boolean);
  abrirFolha(() => folhaPagar(cid, pre));
};
function folhaPagar(cid, pre) {
  const c = cliente(cid);
  const abertos = abertosDoCliente(cid);
  const futuros = D.sessoes.filter(s => s.clienteId === cid && !s.pagamentoId && aguardando(s) && s.data > hoje() && cobravel(s)).map(s => s.id);
  // Já vem marcado o que venceu e as sessões que já aconteceram, mesmo que vençam só no fim do mês
  const marcado = it => (pre.length ? pre.includes(it.id) : it.venc <= hoje() || (it.k === 'sessao' && it.data <= hoje()));
  return {
    title: 'Efetuar pagamento',
    body: abertos.length ? `<form data-submit="salvarPagamento" data-c="${cid}" id="f-pg">
      <p class="small">Cliente: <b class="sens">${esc(nomeV(c))}</b>. Marque o que está sendo pago.</p>
      <div class="card" style="padding:4px 12px;max-height:260px;overflow:auto">${abertos.map(it => `<label class="cb" style="margin:8px 0"><input type="checkbox" name="itens[]" value="${it.k}:${it.id}" data-valor="${it.valor}"${marcado(it) ? ' checked' : ''}><span style="flex:1">${esc(it.desc)} ${(it.k === 'sessao' && futuros.includes(it.id)) || (it.k === 'lanc' && mesDe(it.venc) > mesDe(hoje())) ? badge('futura', 'info') : it.venc < hoje() ? badge('atrasada', 'bad') : ''}<br><span class="tiny">vence ${dataBR(it.venc)}</span></span><b>${moedaBR(it.valor)}</b></label>`).join('')}</div>
      <p style="text-align:right;font-weight:700;margin:8px 0 0">Total a pagar: <span data-total>R$ 0,00</span></p>
      ${chk('isento', false, 'Pagamento isento (zera o valor das sessões marcadas)')}
      <div class="cols">${campo('Data de pagamento', inp('data', hoje(), 'type="date" required'), true)}${campo('Forma de pagamento', `<select name="formaId">${optsFormas(c.plano.forma)}</select>`)}</div>
      ${campo('Observação', inp('obs', '', 'type="text"'))}
      ${campo('Tipo de recibo', `<select name="recibo">${opts([['manual', 'Recibo (PDF)'], ['rs', 'Receita Saúde (controle de emissão)'], ['nenhum', 'Nenhum']], 'manual')}</select>`)}
      <p class="tiny" data-recibo-explica></p>
    </form>` : vazio('Nada em aberto para este cliente.', 'Sessões futuras aparecem aqui quando entram na agenda.'),
    foot: abertos.length ? `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-pg">Salvar</button>` : `<button class="btn" data-act="fecharFolha">Fechar</button>`,
    mount: sh => {
      const f = sh.querySelector('#f-pg'); if (!f) return;
      const up = () => {
        const isento = f.elements.isento.checked;
        const t = isento ? 0 : somar([...f.querySelectorAll('input[name="itens[]"]:checked')], i => +i.dataset.valor);
        sh.querySelector('[data-total]').textContent = moedaBR(t);
        const r = f.elements.recibo.value;
        sh.querySelector('[data-recibo-explica]').textContent = r === 'manual' ? 'Gera o recibo com as datas das sessões e salva em Documentos.' : r === 'rs' ? 'Entra na lista do Receita Saúde como "não emitido" até você marcar a emissão.' : '';
      };
      f.addEventListener('change', up); up();
    },
  };
}
SUBMIT.salvarPagamento = (f, d) => {
  const itens = d.itens || [];
  if (!itens.length) { toast('Marque ao menos um item.'); return; }
  if (d.data > hoje() && d.recibo === 'rs') { toast('O Receita Saúde não aceita pagamento com data futura.'); return; }
  const sessaoIds = itens.filter(x => x.startsWith('sessao:')).map(x => x.slice(7));
  const lancIds = itens.filter(x => x.startsWith('lanc:')).map(x => x.slice(5));
  const pg = registrarPagamento({ clienteId: f.dataset.c, sessaoIds, lancIds, data: d.data, formaId: d.formaId, recibo: d.recibo, obs: d.obs, isento: d.isento });
  fecharTodas();
  let doc = null;
  if (pg.recibo === 'manual' && pg.valor > 0) doc = gerarReciboPagamento(pg);
  salvar(`Pagamento registrado: ${moedaBR(pg.valor)}`, pg.clienteId);
  toast('Pagamento registrado.');
  if (doc) abrirDoc(doc.conteudo);
};

ACT.verPagamento = el => abrirFolha(() => {
  const pg = pagamento(el.dataset.id);
  if (!pg) return { title: 'Pagamento', body: vazio('Pagamento removido.') };
  const c = cliente(pg.clienteId);
  const ss = pg.sessaoIds.map(sessao).filter(Boolean), ls = pg.lancIds.map(id => D.lancamentos.find(l => l.id === id)).filter(Boolean);
  return {
    title: 'Pagamento',
    body: `<dl class="kv"><dt>Cliente</dt><dd class="sens">${esc(nomeV(c))}</dd><dt>Data</dt><dd>${dataBR(pg.data)}</dd><dt>Forma</dt><dd>${esc(forma(pg.formaId)?.nome || '—')}</dd><dt>Valor</dt><dd><b>${moeda(pg.valor)}</b>${pg.isento ? ' (isento)' : ''}</dd>
      <dt>Referente a</dt><dd>${[...ss.map(s => `sessão ${dataBR(s.data)}`), ...ls.map(l => l.descricao)].join(', ') || '—'}</dd>
      <dt>Recibo</dt><dd>${pg.recibo === 'manual' ? 'Recibo em PDF' : pg.recibo === 'rs' ? `Receita Saúde (${pg.rs === 'emitido' ? 'emitido' : 'não emitido'})` : 'Nenhum'}</dd>${pg.obs ? `<dt>Observação</dt><dd>${esc(pg.obs)}</dd>` : ''}</dl>`,
    foot: `<button class="btn btn-danger" data-act="desfazerPg" data-id="${pg.id}">Desfazer pagamento</button><span class="grow"></span>
      ${pg.reciboDocId && D.documentos.some(x => x.id === pg.reciboDocId) ? `<button class="btn" data-act="abrirDocumento" data-id="${pg.reciboDocId}">Ver recibo</button>` : pg.valor > 0 ? `<button class="btn" data-act="gerarReciboPg" data-id="${pg.id}">Gerar recibo</button>` : ''}
      <button class="btn" data-act="editarPagamento" data-id="${pg.id}">Editar</button><button class="btn btn-primary" data-act="fecharFolha">Fechar</button>`,
  };
});
// Corrigir um pagamento já registrado: data, forma, valor de cada item e recibo
ACT.editarPagamento = el => abrirFolha(() => {
  const pg = pagamento(el.dataset.id);
  if (!pg) return { title: 'Pagamento', body: vazio('Pagamento removido.') };
  const itens = [...pg.sessaoIds.map(sessao).filter(Boolean).map(x => ['s', x, `Sessão ${dataBR(x.data)}`, tipoSessao(x)]), ...pg.lancIds.map(id => D.lancamentos.find(l => l.id === id)).filter(Boolean).map(x => ['l', x, x.descricao, x.prop || 'clinica'])];
  return {
    title: 'Editar pagamento',
    body: `<form data-submit="salvarEdicaoPg" data-id="${pg.id}" id="f-epg"><p class="small">Cliente: <b class="sens">${esc(nomeV(cliente(pg.clienteId)))}</b></p>
      ${itens.map(([k, x, rot, tp]) => `<fieldset class="item-pg"><legend>${esc(rot)}</legend><div class="cols">${campo('Valor (R$)', inp(`v_${k}_${x.id}`, valorCampo(x.valor) || '0', 'type="text" inputmode="decimal" required'))}${campoLista('tipo', `t_${k}_${x.id}`, 'Tipo de receita', tp)}</div></fieldset>`).join('')}
      <div class="cols">${campo('Data de pagamento', inp('data', pg.data, 'type="date" required'), true)}${campo('Forma de pagamento', `<select name="formaId">${pg.formaId ? '' : opt('', 'Não informada', '')}${optsFormas(pg.formaId)}</select>`)}</div>
      ${campo('Tipo de recibo', `<select name="recibo">${opts([['manual', 'Recibo (PDF)'], ['rs', 'Receita Saúde (controle de emissão)'], ['nenhum', 'Nenhum']], pg.recibo)}</select>`)}
      ${campo('Observação', inp('obs', pg.obs || '', 'type="text"'))}</form>`,
    foot: '<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-epg">Salvar</button>',
  };
});
SUBMIT.salvarEdicaoPg = (f, d) => {
  const pg = pagamento(f.dataset.id);
  if (d.recibo === 'rs' && d.data > hoje()) { toast('O Receita Saúde não aceita pagamento com data futura.'); return; }
  const novos = [...pg.sessaoIds.map(id => ['s', sessao(id)]), ...pg.lancIds.map(id => ['l', D.lancamentos.find(l => l.id === id)])].filter(x => x[1]).map(([k, x]) => ({ k, x, valor: num(d[`v_${k}_${x.id}`]), prop: d[`t_${k}_${x.id}`] }));
  if (novos.some(n => n.valor < 0)) { toast('O valor não pode ser negativo.'); return; }
  const mudou = pg.data !== d.data || novos.some(n => n.valor !== n.x.valor);
  if (mudou && pg.rs === 'emitido' && !confirma('O recibo deste pagamento já foi emitido no Receita Saúde, e mudar aqui não muda lá. Se precisar, cancele e emita de novo no app da Receita.\n\nSalvar mesmo assim?')) return;
  for (const { k, x, valor, prop } of novos) {
    x.valor = valor;
    if (k === 'l') { x.prop = prop; x.pagoEm = d.data; } else if (prop !== tipoSessao(x)) x.prop = prop;
  }
  const tinhaRecibo = pg.reciboDocId && D.documentos.some(x => x.id === pg.reciboDocId);
  Object.assign(pg, { data: d.data, formaId: d.formaId, obs: d.obs.trim(), rs: d.recibo === 'rs' ? pg.rs || 'pendente' : null, recibo: d.recibo, valor: somar(novos, n => n.valor) });
  if (pg.valor > 0) pg.isento = false;
  // O PDF antigo continua em Documentos; o pagamento passa a pedir um novo
  if (mudou) pg.reciboDocId = null;
  fecharFolha(); salvar(`Pagamento editado: ${moedaBR(pg.valor)}`, pg.clienteId); if (PILHA.length) desenharFolha();
  toast(mudou && tinhaRecibo ? 'Pagamento alterado. O recibo antigo ficou com os dados de antes: gere um novo em "Ver".' : 'Pagamento alterado.');
};
ACT.desfazerPg = el => {
  if (!confirma('Desfazer este pagamento? As sessões voltam a ficar em aberto. O recibo já gerado continua em Documentos.')) return;
  const pg = pagamento(el.dataset.id); desfazerPagamento(pg.id); fecharTodas(); salvar('Pagamento desfeito', pg.clienteId);
};
ACT.gerarReciboPg = el => { const doc = gerarReciboPagamento(pagamento(el.dataset.id)); fecharTodas(); salvar('Recibo gerado', doc.clienteId); abrirDoc(doc.conteudo); };

// ------------------------------------------------------------
// Lançamentos (receita avulsa / despesa)
// ------------------------------------------------------------
ACT.novoLanc = el => abrirFolha(() => folhaLanc(null, el.dataset.tipo, el.dataset.prop));
ACT.editarLanc = el => {
  const l = D.lancamentos.find(x => x.id === el.dataset.id);
  if (l.pagamentoId) ACT.editarPagamento({ dataset: { id: l.pagamentoId } }); else abrirFolha(() => folhaLanc(l));
};
// Lançamento repetido: o "(3/12)" no fim do nome é de cada um; nome, tipo e categoria são da série
function partesNome(l) {
  const t = l?.descricao || '', m = l?.serieId ? /\s*\((\d+)\/(\d+)\)$/.exec(t) : null;
  return m ? { nome: t.slice(0, m.index), num: m[0], i: m[1], n: m[2] } : { nome: t, num: '' };
}
const outrasDaSerie = l => (l?.serieId ? D.lancamentos.filter(x => x.serieId === l.serieId && x.id !== l.id) : []);
// O valor só passa para a frente: o que já foi pago e os meses anteriores ficam como estão
const proximasAbertas = l => outrasDaSerie(l).filter(x => x.venc > l.venc && !x.pagoEm && !x.pagamentoId);
const rotuloSerie = l => [partesNome(l).nome, l.prop || 'clinica', l.categoriaId].join('|');
function folhaLanc(l, tipoNovo, propNova) {
  const tipo = l ? l.tipo : tipoNovo, receita = tipo === 'receita';
  const pn = partesNome(l), outras = outrasDaSerie(l), iguais = outras.every(x => rotuloSerie(x) === rotuloSerie(l)), prox = proximasAbertas(l);
  return {
    title: `${l ? 'Editar' : 'Adicionar'} ${tipo}`,
    body: `<form data-submit="salvarLanc" data-id="${l ? l.id : ''}" data-tipo="${tipo}" id="f-lanc">
      <div class="cols">${campoLista('tipo', 'prop', receita ? 'Tipo de receita' : 'Tipo de despesa', l?.prop || propNova || 'clinica')}${campoLista(receita ? 'catReceita' : 'catDespesa', 'categoriaId', 'Categoria', l?.categoriaId, true)}</div>
      ${campo('Descrição', inp('descricao', pn.nome, 'type="text"'))}
      ${outras.length ? `${chk('todas', iguais, `Usar este nome, tipo e categoria ${outras.length === 1 ? 'também na outra repetição' : `também nas outras ${outras.length} repetições`}`)}
      <p class="tiny">${pn.num ? `Esta é a ${pn.i} de ${pn.n}; o número continua no fim do nome. ` : ''}${iguais ? '' : 'Hoje há repetições com nome, tipo ou categoria diferentes desta. '}Vencimento e pagamento mudam só nesta.</p>` : ''}
      ${tipo === 'receita' ? campo('Cliente (opcional)', `<select name="clienteId">${opt('', '—', l?.clienteId || '')}${optsClientes(l?.clienteId || '', () => true)}</select>`) : ''}
      <div class="cols">${campo('Valor (R$)', inp('valor', valorCampo(l?.valor), 'type="text" inputmode="decimal" required'), true)}${campo('Data de vencimento', inp('venc', l?.venc || hoje(), 'type="date" required'), true)}</div>
      ${prox.length ? chk('valorProx', prox.every(x => x.valor === l.valor), `Usar este valor também ${prox.length === 1 ? 'na próxima repetição, ainda não paga' : `nas próximas ${prox.length} repetições ainda não pagas`}`) : ''}
      ${chk('pago', !!l?.pagoEm, receita ? 'Já recebi' : 'Já paguei')}
      <div data-pagoem${l?.pagoEm ? '' : ' hidden'}>${campo(receita ? 'Recebido em' : 'Pago em', inp('pagoEm', l?.pagoEm || '', 'type="date"'))}</div>
      ${!l ? `${chk('repetir', false, 'Repetir lançamento')}<div class="cols" data-rep hidden>${campo('Recorrência', `<select name="freq">${opts([['mensal', 'Mensalmente'], ['semanal', 'Semanalmente'], ['quinzenal', 'Quinzenalmente'], ['anual', 'Anualmente']], 'mensal')}</select>`)}${campo('Terminar após (repetições)', inp('vezes', 12, 'type="number" min="2" max="120"'))}</div>` : ''}
      ${campo('Observações', `<textarea name="obs" maxlength="400" rows="2" style="min-height:60px">${esc(l?.obs || '')}</textarea>`)}
    </form>`,
    foot: `${l ? `<button class="btn btn-danger" data-act="apagarLanc" data-id="${l.id}">Excluir</button><span class="grow"></span>` : ''}<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-lanc">Salvar</button>`,
    mount: sh => { const f = sh.querySelector('#f-lanc'); f.elements.pago.addEventListener('change', () => { const on = f.elements.pago.checked; sh.querySelector('[data-pagoem]').hidden = !on; if (on && !f.elements.pagoEm.value) f.elements.pagoEm.value = f.elements.venc.value && f.elements.venc.value <= hoje() ? f.elements.venc.value : hoje(); }); if (f.elements.repetir) f.elements.repetir.addEventListener('change', () => { sh.querySelector('[data-rep]').hidden = !f.elements.repetir.checked; });
      // Mexeu no campo: a caixa dele se marca sozinha, a não ser que a pessoa já tenha escolhido
      const marcarAoMudar = (caixa, nomes) => {
        if (!caixa) return; let escolheu = false;
        caixa.addEventListener('change', () => { escolheu = true; });
        nomes.forEach(n => ['input', 'change'].forEach(t => f.elements[n].addEventListener(t, ev => { if (!escolheu && ev.target.value !== '__novo') caixa.checked = true; })));
      };
      marcarAoMudar(f.elements.todas, ['descricao', 'prop', 'categoriaId']);
      marcarAoMudar(f.elements.valorProx, ['valor']); },
  };
}
SUBMIT.salvarLanc = (f, d) => {
  const valor = num(d.valor);
  if (!(valor > 0)) { toast('Informe o valor.'); return; }
  const pagoEm = d.pago ? d.pagoEm || (d.venc <= hoje() ? d.venc : hoje()) : null;
  if (f.dataset.id) {
    const l = D.lancamentos.find(x => x.id === f.dataset.id);
    const num0 = partesNome(l).num, nome = partesNome({ serieId: l.serieId, descricao: d.descricao }).nome.trim();
    const mudam = d.todas ? outrasDaSerie(l).filter(x => rotuloSerie(x) !== [nome, d.prop, d.categoriaId].join('|')) : [];
    mudam.forEach(x => Object.assign(x, { prop: d.prop, categoriaId: d.categoriaId, descricao: nome + partesNome(x).num }));
    const comValor = d.valorProx ? proximasAbertas(l).filter(x => x.valor !== valor) : []; // antes de mudar o vencimento desta
    comValor.forEach(x => { x.valor = valor; });
    Object.assign(l, { prop: d.prop, categoriaId: d.categoriaId, descricao: nome + num0, valor, venc: d.venc, obs: d.obs, clienteId: 'clienteId' in d && !l.auto ? d.clienteId || null : l.clienteId || null });
    l.pagoEm = pagoEm; if (l.auto) l.manual = true;
    const reps = n => `${n} ${n === 1 ? 'repetição' : 'repetições'}`;
    const junto = [mudam.length && `nome, tipo e categoria em mais ${reps(mudam.length)}`, comValor.length && `valor em mais ${reps(comValor.length)}`].filter(Boolean).join('; ');
    fecharFolha(); salvar(`Lançamento editado${junto ? ` (${junto})` : ''}`);
    if (junto) toast(`Salvo. Mudou também: ${junto}.`);
    return;
  }
  const n = d.repetir ? Math.min(120, Math.max(2, +d.vezes || 2)) : 1;
  const serieId = n > 1 ? uid() : null;
  let venc = d.venc;
  for (let i = 0; i < n; i++) {
    D.lancamentos.push({ id: uid(), tipo: f.dataset.tipo, prop: d.prop, categoriaId: d.categoriaId, descricao: d.descricao + (n > 1 ? ` (${i + 1}/${n})` : ''), valor, venc, pagoEm: i === 0 ? pagoEm : null, clienteId: d.clienteId || null, obs: d.obs, serieId });
    venc = d.freq === 'semanal' ? addDias(venc, 7) : d.freq === 'quinzenal' ? addDias(venc, 14) : d.freq === 'anual' ? addMeses(venc, 12) : addMeses(venc, 1);
  }
  fecharFolha(); salvar(`${f.dataset.tipo === 'receita' ? 'Receita' : 'Despesa'} adicionada${n > 1 ? ` (${n}x)` : ''}`); toast('Lançamento salvo.');
};
ACT.apagarLanc = el => {
  const l = D.lancamentos.find(x => x.id === el.dataset.id);
  if (l.pagamentoId) { toast('Desfaça o pagamento antes de excluir.'); return; }
  if (l.auto) { if (!confirma('Cancelar o pacote deste mês? Ele deixa de ser cobrado.')) return; l.cancelado = true; fecharFolha(); salvar('Pacote do mês cancelado', l.clienteId); return; }
  const serie = l.serieId ? D.lancamentos.filter(x => x.serieId === l.serieId && !x.pagoEm && x.venc >= l.venc).length : 0;
  if (serie > 1 && confirma(`Excluir também as próximas ${serie - 1} repetições ainda não pagas?`)) D.lancamentos = D.lancamentos.filter(x => !(x.serieId === l.serieId && !x.pagoEm && x.venc >= l.venc));
  else { if (!confirma('Excluir este lançamento?')) return; D.lancamentos = D.lancamentos.filter(x => x.id !== l.id); }
  fecharFolha(); salvar('Lançamento excluído');
};
