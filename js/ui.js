'use strict';
// Camada de interface: rotas, delegação de eventos, folhas (modais),
// componentes repetidos e a página de documento (visual do documentos-app).

const ROTA = { r: 'painel', p: {} };
const VIEWS = {};   // rota -> (params) => html
const ACT = {};     // data-act -> (el, ev) => void
const SUBMIT = {};  // data-submit -> (form, dados) => void
const CHANGE = {};  // data-change -> (el, ev) => void
const MOD_DA_ROTA = { painel: 'painel', clientes: 'clientes', cliente: 'clientes', sessao: 'clientes', agenda: 'agenda', financeiro: 'financeiro', documentos: 'documentos', relatorios: 'relatorios', clinica: 'painel', config: 'painel' };

function go(r, p = {}) {
  ROTA.r = r; ROTA.p = p;
  document.body.classList.remove('drawer');
  render();
  window.scrollTo(0, 0);
}
function render() {
  if (!D) return;
  const nav = ROTA.r === 'cliente' || ROTA.r === 'sessao' ? 'clientes' : ROTA.r;
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.r === nav));
  let mod = MOD_DA_ROTA[ROTA.r] || 'painel';
  if (ROTA.r === 'cliente' && ROTA.p.aba === 'documentos') mod = 'documentos';
  if (ROTA.r === 'config' && ROTA.p.aba === 'modelos') mod = 'documentos';
  if (ROTA.r === 'painel' || ROTA.r === 'sessao') mod = ROTA.r === 'sessao' ? 'agenda' : 'painel';
  document.body.dataset.mod = mod;
  document.body.dataset.sub = ROTA.r === 'financeiro' ? (ROTA.p.aba || 'painel') : '';
  document.body.classList.toggle('privado', !!D.config.privado);
  $('#btn-privado').classList.toggle('on', !!D.config.privado);
  $('.brand img').src = D.perfil.logo || MARCA.logoApp;
  $('.brand img').classList.toggle('logo-propria', !!D.perfil.logo);
  $('#main').innerHTML = (VIEWS[ROTA.r] || VIEWS.painel)(ROTA.p);
  if (ROTA.r === 'documentos') montarPrevia();
}

// ------------------------------------------------------------
// Delegação
// ------------------------------------------------------------
document.addEventListener('click', ev => {
  const a = ev.target.closest('[data-act]');
  if (!a || !ACT[a.dataset.act]) return;
  if (a.tagName === 'A' && a.getAttribute('href') && !a.getAttribute('href').startsWith('#')) { ACT[a.dataset.act](a, ev); return; }
  ev.preventDefault();
  ACT[a.dataset.act](a, ev);
});
document.addEventListener('submit', ev => {
  const f = ev.target.closest('form[data-submit]');
  if (!f) return;
  ev.preventDefault();
  $$('.campo-lista', f).forEach(cx => { if (!cx.querySelector('.novo-item').hidden && cx.querySelector('[data-novo-item]').value.trim()) criarItemDaLista(cx); });
  SUBMIT[f.dataset.submit]?.(f, dadosForm(f));
});
['change', 'input'].forEach(tipo => document.addEventListener(tipo, ev => {
  const el = ev.target.closest('[data-change]');
  if (!el) return;
  if (tipo === 'input' && !el.matches('[data-live]')) return;
  CHANGE[el.dataset.change]?.(el, ev);
}));

function dadosForm(f) {
  const o = {};
  for (const el of f.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      if (el.name.endsWith('[]')) { const k = el.name.slice(0, -2); (o[k] ||= []); if (el.checked) o[k].push(el.value); }
      else o[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}

ACT.go = el => go(el.dataset.r, el.dataset.p ? JSON.parse(el.dataset.p) : {});
ACT.drawer = () => document.body.classList.toggle('drawer');
ACT.privado = () => {
  D.config.privado = !D.config.privado; persistir();
  // Com formulário preenchido e não salvo, só borra: redesenhar apagaria o texto
  const digitando = $$('#main form input:not([type=checkbox]):not([type=radio]), #main form textarea').some(i => i.value !== i.defaultValue);
  if (!digitando) { render(); return; }
  document.body.classList.toggle('privado', D.config.privado);
  $('#btn-privado').classList.toggle('on', D.config.privado);
};
// Clique fora do menu lateral (mobile) fecha
document.addEventListener('click', ev => {
  if (document.body.classList.contains('drawer') && !ev.target.closest('.side') && !ev.target.closest('.burger')) document.body.classList.remove('drawer');
});
const rotaAttr = (r, p) => `data-act="go" data-r="${r}" data-p='${esc(JSON.stringify(p || {}))}'`;

// ------------------------------------------------------------
// Folhas (pilha de modais com função de render)
// ------------------------------------------------------------
const PILHA = [];
function abrirFolha(fn) { PILHA.push(fn); desenharFolha(); }
function desenharFolha() {
  const fn = PILHA[PILHA.length - 1];
  if (!fn) { $('#backdrop').classList.remove('on'); $('#sheet').innerHTML = ''; return; }
  const f = fn();
  const sh = $('#sheet');
  sh.className = 'sheet' + (f.wide ? ' wide' : '');
  sh.innerHTML = `<div class="sheet-head"><h3>${f.title}</h3><button class="round" data-act="fecharFolha" aria-label="Fechar">✕</button></div>${f.body}${f.foot ? `<div class="sheet-foot">${f.foot}</div>` : ''}`;
  $('#backdrop').classList.add('on');
  f.mount?.(sh);
  const foco = sh.querySelector('[autofocus]'); if (foco) setTimeout(() => foco.focus(), 60);
}
function fecharFolha() { PILHA.pop(); desenharFolha(); }
function fecharTodas() { PILHA.length = 0; desenharFolha(); }
ACT.fecharFolha = () => fecharFolha();
ACT.tentarSalvar = async () => { fecharFolha(); falhaAoSalvar = false; persistir(); await salvando; if (!falhaAoSalvar) toast('Salvo.'); };
$('#backdrop').addEventListener('mousedown', ev => { if (ev.target.id === 'backdrop') fecharFolha(); });
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if ($('#modal-doc').classList.contains('on')) { fecharDoc(); return; }
  if (PILHA.length) fecharFolha();
});

let toastTimer;
function toast(msg) {
  $('.toast')?.remove(); clearTimeout(toastTimer);
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); toastTimer = setTimeout(() => t.remove(), 2600);
}
// Aviso com um botão, para desfazer o que acabou de acontecer
function toastAcao(msg, rotulo, fn) {
  toast(msg); clearTimeout(toastTimer);
  const t = $('.toast'), b = document.createElement('button');
  b.type = 'button'; b.className = 'toast-btn'; b.textContent = rotulo;
  b.addEventListener('click', () => { t.remove(); fn(); });
  t.appendChild(b); toastTimer = setTimeout(() => t.remove(), 12000);
}
const confirma = msg => window.confirm(msg);

// ------------------------------------------------------------
// Componentes
// ------------------------------------------------------------
const priv = () => D.config.privado;
const nomeV = c => (c ? (priv() ? iniciais(nomeCliente(c)) : nomeCliente(c)) : '—');
const moeda = v => (priv() ? 'R$ •••' : moedaBR(v));
const sens = v => `<span class="sens">${esc(v)}</span>`;
const avatar = (c, lg) => `<span class="avatar${lg ? ' lg' : ''}" style="--c:${esc(c?.adicionais?.cor || '#0E4C63')}">${esc(iniciais(nomeCliente(c)))}</span>`;
const badge = (txt, tipo = '') => `<span class="badge ${tipo}">${esc(txt)}</span>`;
const badgeSit = s => badge(sitCurta(s), SIT[s.situacao].b);
const badgeStatus = c => badge(STATUS_CLIENTE[c.status], { ativo: 'ok', espera: 'info', alta: '', desativado: '', desistente: 'warn' }[c.status]);
const vazio = (t, s = '') => `<div class="empty"><b>${esc(t)}</b>${esc(s)}</div>`;
const opt = (v, l, sel) => `<option value="${esc(v)}"${String(sel) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;
const opts = (pares, sel) => pares.map(([v, l]) => opt(v, l, sel)).join('');
const campo = (label, html, obrig) => `<label class="f"><span>${esc(label)}${obrig ? ' <i>*</i>' : ''}</span>${html}</label>`;
const inp = (name, val, attrs = '') => `<input name="${name}" value="${esc(val)}" ${attrs}>`;
const txa = (name, val, attrs = '') => `<textarea name="${name}" ${attrs}>${esc(val)}</textarea>`;
const chk = (name, checked, label) => `<label class="cb"><input type="checkbox" name="${name}"${checked ? ' checked' : ''}><span>${label}</span></label>`;
const pageHead = (titulo, sub, acoes = '') => `<div class="page-head"><h1>${titulo}${sub ? `<span class="sub">${sub}</span>` : ''}</h1>${acoes}</div>`;
const subnav = (itens, atual, act, extra = '') => `<div class="subnav">${itens.map(([k, l]) => `<button class="${k === atual ? 'on' : ''}" data-act="${act}" data-k="${k}" ${extra}>${esc(l)}</button>`).join('')}</div>`;
const optsClientes = (sel, filtro = c => c.status === 'ativo' || c.status === 'espera') =>
  [...D.clientes].filter(c => filtro(c) || c.id === sel).sort((a, b) => nomeCliente(a).localeCompare(nomeCliente(b), 'pt-BR')).map(c => opt(c.id, nomeCliente(c), sel)).join('');
const optsFormas = sel => D.config.formas.map(f => opt(f.id, f.nome, sel)).join('');
const optsServicos = sel => D.config.servicos.filter(s => !s.arquivado || s.id === sel).map(s => opt(s.id, s.nome, sel)).join('');
// Listas em que dá para criar uma opção ali mesmo, sem trocar de tela nem perder
// o que já foi preenchido. `criar` devolve o item, novo ou já existente.
const acharOuCriar = (lista, nome, novo) => { let x = lista.find(y => normTxt(y.nome) === normTxt(nome)); if (x) x.arquivado = false; else { x = novo(); lista.push(x); } return x; };
const optsTipos = sel => D.config.tipos.filter(t => !t.arquivado || t.id === sel).map(t => opt(t.id, t.nome, sel)).join('');
const optsCategorias = receita => sel => D.config.categorias.filter(c => (c.tipo === 'receita') === receita).map(c => opt(c.id, c.nome, sel)).join('');
const criarCategoria = tipo => nome => { let x = D.config.categorias.find(c => normTxt(c.nome) === normTxt(nome) && (c.tipo === 'receita') === (tipo === 'receita')); if (!x) { x = { id: uid(), nome, tipo }; D.config.categorias.push(x); } return x; };
const LISTAS = {
  servico: { opts: optsServicos, novo: '+ Adicionar outro serviço…', dica: 'Escreva o serviço', sugestoes: SERVICOS_SUGERIDOS, criar: nome => acharOuCriar(D.config.servicos, nome, () => servicoNovo(nome)) },
  tipo: { opts: optsTipos, novo: '+ Adicionar outro tipo…', dica: 'Ex.: Aulas', sugestoes: TIPOS_SUGERIDOS, criar: nome => acharOuCriar(D.config.tipos, nome, () => ({ id: uid(), nome })) },
  catReceita: { opts: optsCategorias(true), novo: '+ Adicionar outra categoria…', dica: 'Escreva a categoria', sugestoes: [], criar: criarCategoria('receita') },
  catDespesa: { opts: optsCategorias(false), novo: '+ Adicionar outra categoria…', dica: 'Escreva a categoria', sugestoes: [], criar: criarCategoria('variavel') },
};
const campoLista = (lista, name, label, sel, obrig) => {
  const L = LISTAS[lista];
  return `<div class="f campo-lista" data-lista="${lista}"><label><span>${esc(label)}${obrig ? ' <i>*</i>' : ''}</span>
  <select name="${name}" data-lista="${lista}" data-change="escolheLista" data-antes="${esc(sel || '')}">${L.opts(sel)}<option value="__novo">${L.novo}</option></select></label>
  <div class="novo-item" hidden><input type="text" data-novo-item list="sug-${lista}" maxlength="60" placeholder="${esc(L.dica)}" aria-label="${esc(L.dica)}"><button type="button" class="btn btn-sm btn-primary" data-act="criarItem">Adicionar</button><button type="button" class="btn btn-sm" data-act="cancelarItem" aria-label="Cancelar">✕</button></div><datalist id="sug-${lista}">${L.sugestoes.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>`;
};
const campoServico = (label, sel, obrig) => campoLista('servico', 'servicoId', label, sel || servicoPadrao()?.id, obrig);
CHANGE.escolheLista = el => {
  if (el.value !== '__novo') { el.dataset.antes = el.value; return; }
  const cx = el.closest('.campo-lista');
  el.value = el.dataset.antes; if (!el.value || el.value === '__novo') el.selectedIndex = 0;
  cx.querySelector('.novo-item').hidden = false; cx.querySelector('[data-novo-item]').focus();
};
function criarItemDaLista(cx) {
  const txt = cx.querySelector('[data-novo-item]'), nome = txt.value.trim().replace(/\s+/g, ' ');
  if (!nome) { txt.focus(); return; }
  const x = LISTAS[cx.dataset.lista].criar(nome);
  registrar(`Adicionado à lista: ${x.nome}`); persistir();
  $$(`select[data-lista="${cx.dataset.lista}"]`).forEach(sl => { if (![...sl.options].some(o => o.value === x.id)) sl.insertBefore(new Option(x.nome, x.id), sl.querySelector('option[value="__novo"]')); });
  txt.value = ''; cx.querySelector('.novo-item').hidden = true;
  const sel = cx.querySelector('select'); sel.value = x.id; sel.dispatchEvent(new Event('change', { bubbles: true }));
  toast(`"${x.nome}" adicionado.`);
}
ACT.criarItem = el => criarItemDaLista(el.closest('.campo-lista'));
ACT.cancelarItem = el => { const cx = el.closest('.campo-lista'); cx.querySelector('[data-novo-item]').value = ''; cx.querySelector('.novo-item').hidden = true; };
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches?.('[data-novo-item]')) { ev.preventDefault(); criarItemDaLista(ev.target.closest('.campo-lista')); } });

function linkWhatsApp(c, s) {
  if (!c) return null;
  const tel = soDigitos(c.responsavel.ativo && c.responsavel.lembretes && c.responsavel.celular ? c.responsavel.celular : (c.celular || c.telefone));
  if (tel.length < 10) return null;
  const numero = tel.length <= 11 ? '55' + tel : tel;
  const txt = D.config.lembrete
    .replace(/\{nome\}/g, primeiroNome(nomeCliente(c)))
    .replace(/\{quando\}/g, quandoTxt(s.data))
    .replace(/\{data\}/g, dataBR(s.data))
    .replace(/\{hora\}/g, horaTxt(s.inicio));
  return `https://wa.me/${numero}?text=${encodeURIComponent(txt)}`;
}
function botaoWhats(s, rotulo = '') {
  const url = linkWhatsApp(cliente(s.clienteId), s);
  if (!url) return '';
  return `<a class="btn btn-sm btn-wa" href="${esc(url)}" target="_blank" rel="noopener" data-act="lembrou" data-id="${s.id}" title="Lembrete pelo WhatsApp">💬${rotulo ? ' ' + rotulo : ''}${s.lembrete ? ' ✓' : ''}</a>`;
}
ACT.lembrou = el => { const s = sessao(el.dataset.id); if (s) { s.lembrete = hoje(); registrar('Lembrete enviado', s.clienteId); persistir(); setTimeout(render, 300); } };

// ------------------------------------------------------------
// Página de documento (shells do documentos-app)
// ------------------------------------------------------------
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === 'class') node.className = v; else if (k === 'text') node.textContent = v; else node.setAttribute(k, v);
  });
  children.forEach(c => node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return node;
}
// Cabeçalho do documento: logo enviada pela pessoa (sobre branco, porque as
// cores dela são desconhecidas); senão a marca desta cópia; senão nome e título
function marcaDoc(escura) {
  const p = D.perfil;
  if (p.logo) return el('img', { src: p.logo, alt: '', class: 'logo-propria', decoding: 'sync' });
  if (MARCA.docClaro) return el('img', { src: escura ? MARCA.docEscuro : MARCA.docClaro, alt: '', decoding: 'sync' });
  return el('div', { class: 'doc-marca' }, [el('b', { text: p.nome || '[seu nome]' }), el('span', { text: tituloProf() })]);
}
function renderDocPage(container, conteudo) {
  const shell = conteudo.shell || 'letterhead';
  const cor = conteudo.cor || 'petroleo';
  const minimal = cor === 'branco';
  const ef = minimal ? 'minimal' : shell;
  const escura = !minimal && cor !== 'areia' && cor !== 'verde';
  container.className = 'doc-page shell-' + ef + ' from-' + shell + (conteudo.subtitulo ? ' has-subtitle' : '');
  container.dataset.cor = minimal ? 'petroleo' : cor;
  container.innerHTML = '';
  const assin = el('div', { class: 'signature-area' });
  (conteudo.assinaturas || []).forEach(a => assin.appendChild(el('div', { class: 'sig-block' }, [el('div', { class: 'line' }), el('p', { class: 'sname', text: a.nome }), el('p', { class: 'ssub', text: a.sub })])));
  if (ef === 'teal') {
    container.appendChild(el('div', { class: 'logo-block' }, [marcaDoc(escura)]));
    container.appendChild(el('div', { class: 'doc-title', text: conteudo.titulo }));
    const corpo = el('div', { class: 'corpo' }); (conteudo.corpo || []).forEach(p => corpo.appendChild(el('p', { text: p, style: 'margin:0 0 4mm' })));
    container.appendChild(corpo);
    container.appendChild(el('p', { class: 'local-data', text: conteudo.localData || '' }));
    container.appendChild(assin);
    return;
  }
  if (ef === 'minimal') {
    const dagua = D.perfil.logo || MARCA.marcaDagua;
    if (dagua) container.appendChild(el('div', { class: 'watermark' }, [el('img', { src: dagua, alt: '' })]));
    container.appendChild(el('div', { class: 'header-min' }, [marcaDoc(false)]));
  } else container.appendChild(el('div', { class: 'band' }, [marcaDoc(escura)]));
  const body = el('div', { class: 'doc-body' });
  body.appendChild(el('div', { class: 'doc-title', text: conteudo.titulo }));
  if (conteudo.subtitulo) body.appendChild(el('div', { class: 'doc-subtitle', text: conteudo.subtitulo }));
  if (conteudo.abertura) body.appendChild(el('p', { class: 'abertura', text: conteudo.abertura }));
  if (conteudo.corpo?.length) { const corpo = el('div', { class: 'corpo' }); conteudo.corpo.forEach(p => corpo.appendChild(el('p', { text: p }))); body.appendChild(corpo); }
  (conteudo.clausulas || []).forEach(cl => body.appendChild(el('div', { class: 'clause' }, [el('p', { class: 'clause-title', text: cl.titulo }), el('p', { text: cl.texto, style: 'white-space:pre-line' })])));
  if (conteudo.fechamento) body.appendChild(el('p', { text: conteudo.fechamento }));
  if (conteudo.localData) body.appendChild(el('p', { class: 'local-data', text: conteudo.localData }));
  body.appendChild(assin);
  container.appendChild(body);
}
function abrirDoc(conteudo) {
  renderDocPage($('#doc-page'), conteudo);
  $('#modal-doc').classList.add('on');
}
function fecharDoc() { $('#modal-doc').classList.remove('on'); }
ACT.fecharDoc = () => fecharDoc();
ACT.imprimirDoc = () => window.print();
// Título + registro. Quem não é psicólogo(a) pode não ter CRP: aí sai só o título
const registroProf = () => (D.perfil.crp ? `CRP ${D.perfil.crp}` : /psic[oó]log/i.test(D.perfil.titulo) || !D.perfil.titulo ? 'CRP [CRP]' : '');
const tituloProf = () => [D.perfil.titulo || '[sua profissão]', registroProf()].filter(Boolean).join(' · ');
const assinaturaProf = () => [{ nome: D.perfil.nome || '[seu nome]', sub: tituloProf() }];
const corDoc = () => D.perfil.corDoc || 'petroleo';
const localData = (iso = hoje()) => `${D.perfil.cidade || '[cidade]'}, ${dataExtenso(iso)}.`;

function baixarArquivo(nome, conteudo, tipo = 'application/json') {
  const blob = new Blob([conteudo], { type: tipo });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const csv = linhas => '﻿' + linhas.map(l => l.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
