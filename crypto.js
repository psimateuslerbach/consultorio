// Cofre criptografado: a senha nunca é salva. Ela deriva (via PBKDF2) uma
// chave AES-GCM que criptografa todos os dados de uma vez.
// Sem a senha certa, o AES-GCM falha na autenticação e a descriptografia
// dá erro (não existe "quase certo" — ou abre, ou não abre).
// Não existe recuperação de senha: perder a senha é perder os dados.

const PBKDF2_ITERATIONS = 250000;

function bufToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function base64ToBuf(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function deriveKey(password, saltBuf) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBuf, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptJSON(key, obj) {
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = enc.encode(JSON.stringify(obj));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return { iv: bufToBase64(iv), ciphertext: bufToBase64(ciphertext) };
}

async function decryptJSON(key, ivB64, ciphertextB64) {
  const iv = new Uint8Array(base64ToBuf(ivB64));
  const ciphertext = base64ToBuf(ciphertextB64);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

// ---------- Onde o cofre mora ----------
// IndexedDB: cabe muito mais que o localStorage (uns 5 MB), que era usado antes.
// O registro atual fica também em memória (REG) para as consultas rápidas.
const LEGADO = 'consultorio-vault-v1', MIGRADO = 'consultorio-migrado';
let REG = null;
let AVISO_COFRE = '';
const SAL = new WeakMap(); // chave -> salt com que ela foi derivada: os dois gravam sempre juntos

const registroValido = r => !!(r && r.salt && r.iv && r.ciphertext);
function bancoCofre(modo, fn) {
  return new Promise((ok, erro) => {
    const ab = indexedDB.open('consultorio-cofre', 1);
    ab.onupgradeneeded = () => ab.result.createObjectStore('r');
    ab.onerror = () => erro(ab.error);
    ab.onsuccess = () => {
      const db = ab.result;
      try {
        const tx = db.transaction('r', modo, { durability: 'strict' }), rq = fn(tx.objectStore('r'));
        tx.oncomplete = () => { db.close(); ok(rq && rq.result); };
        tx.onabort = tx.onerror = () => { db.close(); erro(tx.error || new Error('gravação interrompida')); };
      } catch (e) { db.close(); erro(e); }
    };
  });
}
function registroLegado() { try { const r = JSON.parse(localStorage.getItem(LEGADO)); return registroValido(r) ? r : null; } catch (e) { return null; } }

// Lê o cofre. Na primeira vez, traz o que estava no armazenamento antigo (a
// cópia antiga fica lá, parada). Se o navegador falhar, lança erro: nunca
// finge que o cofre não existe.
async function carregarCofre() {
  AVISO_COFRE = '';
  let rec = await bancoCofre('readonly', s => s.get('atual'));
  const antigo = rec ? null : registroLegado();
  if (antigo) {
    const quando = localStorage.getItem(MIGRADO);
    if (quando) AVISO_COFRE = `Os dados mais recentes não estão mais neste navegador. Há só uma cópia de ${quando}. Se você tem um backup mais novo, restaure-o antes de entrar.`;
    else {
      await bancoCofre('readwrite', s => s.put(antigo, 'atual'));
      const lido = await bancoCofre('readonly', s => s.get('atual'));
      if (!lido || lido.ciphertext !== antigo.ciphertext) throw new Error('a cópia para o novo armazenamento falhou');
      localStorage.setItem(MIGRADO, new Date().toLocaleDateString('pt-BR'));
    }
    rec = antigo;
  }
  REG = registroValido(rec) ? rec : null;
  return REG;
}
async function gravarRegistro(rec) {
  await bancoCofre('readwrite', s => s.put(rec, 'atual'));
  REG = rec;
}
const vaultExists = () => !!REG;

// Restaurar guarda o cofre que estava aqui, para poder voltar atrás
async function restaurarRegistro(rec) {
  const antes = REG;
  const novo = { salt: rec.salt, iv: rec.iv, ciphertext: rec.ciphertext, v: 1, restaurado: !!antes };
  await bancoCofre('readwrite', s => { if (antes) s.put(antes, 'anterior'); return s.put(novo, 'atual'); });
  REG = novo;
}
async function voltarRegistro() {
  const antes = await bancoCofre('readonly', s => s.get('anterior'));
  if (!registroValido(antes)) throw new Error('não há cofre anterior');
  await gravarRegistro(antes);
}

async function criarCofre(password, dadosIniciais) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  SAL.set(key, bufToBase64(salt));
  await salvarCofre(key, dadosIniciais);
  return key;
}

// Lança erro se a senha estiver errada (falha de autenticação do AES-GCM).
async function desbloquearCofre(password) {
  if (!REG) throw new Error('Nenhum cofre encontrado.');
  const { salt, iv, ciphertext } = REG;
  const key = await deriveKey(password, base64ToBuf(salt));
  const dados = await decryptJSON(key, iv, ciphertext);
  SAL.set(key, salt);
  return { key, dados };
}

const cifrarCofre = async (key, dados) => ({ salt: SAL.get(key), ...await encryptJSON(key, dados), v: 1 });
async function salvarCofre(key, dados) { await gravarRegistro(await cifrarCofre(key, dados)); }

async function resetarCofre() {
  await bancoCofre('readwrite', s => s.clear());
  localStorage.removeItem(LEGADO); localStorage.removeItem(MIGRADO);
  REG = null;
}

function cryptoDisponivel() {
  return !!(window.crypto && window.crypto.subtle);
}
