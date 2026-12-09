// @ts-nocheck — geometria procedural em JS puro (three.js); tipagem não agrega aqui.
// Sophit · animações de execução (three.js)
// Carregado sob demanda (import dinâmico) só quando a aluna abre um exercício.
// Uma entrada move tudo: a fase da repetição e ∈ [0,1]. Boneca, carga e cabos
// são posicionados a partir dela (IK de 2 ossos para braços e pernas).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOGO, CICLO, repeticao, ritmoDe } from './catalogo';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── Paleta (neutro + rosa da plataforma como único acento) ─────────────
export const COR = {
  pele: 0xe0a985, cabelo: 0x4e3024, blusa: 0xa19799, short: 0x382c2f, tenis: 0x3a2e31, sola: 0xf4efef,
  estrutura: 0x9b9396, escuro: 0x564b4e, estofado: 0x3f3336, chao: 0xe2d6d9, metal: 0xc9c3c5,
  acento: 0xe8799f, fundo: 0xf5f0f1,
};

// Materiais PBR: o ambiente de estúdio (RoomEnvironment) dá reflexo suave; metal só na barra.
const PERFIL = {
  [COR.pele]: { roughness: 0.62 }, [COR.cabelo]: { roughness: 0.5 },
  [COR.blusa]: { roughness: 0.9 }, [COR.short]: { roughness: 0.85 },
  [COR.tenis]: { roughness: 0.7 }, [COR.sola]: { roughness: 0.8 },
  [COR.estrutura]: { roughness: 0.42, metalness: 0.55 }, [COR.escuro]: { roughness: 0.55, metalness: 0.2 },
  [COR.estofado]: { roughness: 0.55 }, [COR.chao]: { roughness: 0.95 },
  [COR.metal]: { roughness: 0.3, metalness: 0.85 }, [COR.acento]: { roughness: 0.45 },
};
const mats = new Map();
function mat(c) {
  if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0, ...(PERFIL[c] ?? {}) }));
  return mats.get(c);
}
const mesh = (g, c) => { const m = new THREE.Mesh(g, mat(c)); m.castShadow = true; m.receiveShadow = true; return m; };
const sph = (r, c, w = 28, h = 20) => mesh(new THREE.SphereGeometry(r, w, h), c);
const box = (w, h, d, c) => {
  const r = Math.min(0.03, Math.min(w, h, d) / 2.4);
  return mesh(new RoundedBoxGeometry(w, h, d, 3, r), c);
};
const cyl = (rt, rb, h, c, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), c);
const cap = (r, len, c) => mesh(new THREE.CapsuleGeometry(r, len, 8, 18), c);

/** Sólido torneado (LatheGeometry) a partir de um perfil [raio, y]; aceita o perfil em qualquer sentido. */
function torneado(perfil, c, seg = 28) {
  const p = perfil[0][1] > perfil[perfil.length - 1][1] ? [...perfil].reverse() : perfil; // y crescente: normais para fora
  const g = new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y)), seg);
  g.computeVertexNormals();
  return mesh(g, c);
}
/**
 * Membro afinando de r1 (topo, y=0) para r2 (base, y=−len), com volume muscular
 * `bojo` centrado em `pico` (0..1 do comprimento). Pontas em meia esfera.
 */
function membro(r1, r2, len, c, bojo = 0, pico = 0.35) {
  const p = [];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; p.push([Math.sin(a) * r2, -len - Math.cos(a) * r2]); }
  for (let i = 13; i >= 1; i--) {
    const t = i / 14;
    p.push([lerp(r1, r2, t) + bojo * Math.exp(-(((t - pico) / 0.22) ** 2)), -t * len]);
  }
  for (let i = 6; i >= 0; i--) { const a = (i / 6) * Math.PI / 2; p.push([Math.sin(a) * r1, Math.cos(a) * r1]); }
  return torneado(p, c);
}

// ── Boneca ─────────────────────────────────────────────────────────────
// Olha para +X, para cima +Y, direita = +Z. Medidas em metros (~1,65 m).
export const L = { coxa: 0.42, canela: 0.41, braco: 0.27, antebraco: 0.25, tronco: 0.43, tornozelo: 0.07 };

function makeFigure() {
  const raiz = new THREE.Group();            // pelve
  // Short: quadril arredondado (torneado e achatado na frente/trás)
  const short = torneado([[0.0005, 0.085], [0.1, 0.08], [0.118, 0.04], [0.132, -0.01], [0.135, -0.05], [0.125, -0.09], [0.07, -0.115], [0.0005, -0.12]], COR.short);
  short.scale.set(0.82, 1, 1.32); short.userData.musculo = 'gluteo'; raiz.add(short);

  const coluna = new THREE.Group(); raiz.add(coluna);
  // Tronco feminino: cintura marcada, costelas, busto e ombros
  const tronco = torneado([
    [0.0005, 0.0], [0.105, 0.02], [0.1, 0.1], [0.092, 0.16], [0.102, 0.24], [0.114, 0.3], [0.118, 0.34],
    [0.112, 0.39], [0.1, 0.43], [0.075, 0.47], [0.045, 0.495], [0.0005, 0.5],
  ].map(([r, y]) => [r, y]), COR.blusa);
  tronco.scale.set(0.78, 1, 1.42); tronco.userData.musculo = 'tronco'; coluna.add(tronco);
  const faixa = torneado([[0.0005, 0.06], [0.104, 0.055], [0.106, 0.035], [0.104, 0.015], [0.0005, 0.01]], COR.short);
  faixa.scale.set(0.8, 1, 1.36); coluna.add(faixa); // cós do short
  const pescoco = cyl(0.037, 0.043, 0.1, COR.pele, 20); pescoco.position.y = 0.5; coluna.add(pescoco);

  const cabeca = new THREE.Group(); cabeca.position.y = 0.61; coluna.add(cabeca);
  const rosto = sph(0.096, COR.pele, 32, 24); rosto.scale.set(1.04, 1.12, 0.94); cabeca.add(rosto);
  const queixo = sph(0.06, COR.pele, 20, 14); queixo.position.set(0.035, -0.06, 0); queixo.scale.set(1, 0.8, 1.05); cabeca.add(queixo);
  const cabelo = mesh(new THREE.SphereGeometry(0.104, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), COR.cabelo);
  cabelo.rotation.z = 0.62; cabelo.position.set(-0.008, 0.008, 0); cabelo.scale.set(1.04, 1.12, 0.99); cabeca.add(cabelo);
  const franja = mesh(new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.3), COR.cabelo);
  franja.rotation.z = -0.55; franja.position.set(0.004, 0.012, 0); franja.scale.set(1.02, 1.1, 0.99); cabeca.add(franja);
  const prende = cyl(0.026, 0.026, 0.02, COR.escuro, 16); prende.position.set(-0.112, 0.045, 0); prende.rotation.z = Math.PI / 2 - 0.5; cabeca.add(prende);
  const rabo = torneado([[0.0005, 0.02], [0.03, 0.01], [0.038, -0.03], [0.034, -0.09], [0.018, -0.14], [0.0005, -0.16]], COR.cabelo);
  // Rabo de cavalo num pivô próprio (na presilha) para poder balançar
  const raboPivo = new THREE.Group(); raboPivo.position.set(-0.112, 0.045, 0); cabeca.add(raboPivo);
  rabo.position.set(-0.013, -0.005, 0); rabo.rotation.z = -0.55; raboPivo.add(rabo);
  for (const s of [-1, 1]) { const o = sph(0.016, COR.pele, 10, 8); o.scale.set(0.6, 1, 0.5); o.position.set(-0.005, -0.01, s * 0.09); cabeca.add(o); }
  const nariz = sph(0.014, COR.pele, 10, 8); nariz.position.set(0.098, -0.012, 0); nariz.scale.set(1, 1.3, 0.9); cabeca.add(nariz);

  const bracos = [-1, 1].map(s => {
    const ombro = new THREE.Group(); ombro.position.set(0, 0.43, s * 0.165); coluna.add(ombro);
    const manga = sph(0.052, COR.blusa); manga.userData.musculo = 'ombro'; manga.scale.set(1.02, 0.95, 1.02); manga.position.y = -0.012; ombro.add(manga);
    const b = membro(0.044, 0.033, L.braco, COR.pele, 0.006, 0.3); b.userData.musculo = 'braco'; ombro.add(b);
    const cotovelo = new THREE.Group(); cotovelo.position.y = -L.braco; ombro.add(cotovelo);
    const a = membro(0.034, 0.024, L.antebraco, COR.pele, 0.006, 0.22); a.userData.musculo = 'antebraco'; cotovelo.add(a);
    const punho = new THREE.Group(); punho.position.y = -L.antebraco; cotovelo.add(punho);
    const mao = sph(0.034, COR.pele, 18, 14); mao.scale.set(0.95, 1.35, 0.95); mao.position.y = -0.035; punho.add(mao);
    return { s, ombro, cotovelo, punho };
  });

  const pernas = [-1, 1].map(s => {
    const quadril = new THREE.Group(); quadril.position.set(0, -0.03, s * 0.09); raiz.add(quadril);
    const sh = membro(0.082, 0.07, 0.15, COR.short); quadril.add(sh);       // perna do short
    const c = membro(0.072, 0.046, L.coxa, COR.pele, 0.01, 0.3); c.userData.musculo = 'coxa'; quadril.add(c);
    const joelho = new THREE.Group(); joelho.position.y = -L.coxa; quadril.add(joelho);
    const k = membro(0.047, 0.028, L.canela, COR.pele, 0.012, 0.28); k.userData.musculo = 'panturrilha'; joelho.add(k);  // panturrilha
    const tornozelo = new THREE.Group(); tornozelo.position.y = -L.canela; joelho.add(tornozelo);
    const tenis = box(0.2, 0.07, 0.088, COR.tenis); tenis.position.set(0.048, -0.032, 0); tornozelo.add(tenis);
    const bico = sph(0.044, COR.tenis, 16, 12); bico.scale.set(1.1, 0.8, 1); bico.position.set(0.13, -0.04, 0); tornozelo.add(bico);
    const sola = box(0.225, 0.02, 0.095, COR.sola); sola.position.set(0.05, -0.068, 0); tornozelo.add(sola);
    const meia = cyl(0.032, 0.034, 0.04, COR.sola, 16); meia.position.y = 0.01; tornozelo.add(meia);
    return { s, quadril, joelho, tornozelo };
  });

  const fig = { raiz, coluna, cabeca, bracos, pernas, raboPivo, tronco };
  fig.resetar = () => {
    raiz.position.set(0, 0.93, 0); raiz.quaternion.identity(); coluna.quaternion.identity(); cabeca.quaternion.identity();
    for (const b of bracos) { b.ombro.quaternion.identity(); b.cotovelo.quaternion.identity(); b.punho.quaternion.identity(); }
    for (const p of pernas) { p.quadril.quaternion.identity(); p.joelho.quaternion.identity(); p.tornozelo.quaternion.identity(); }
  };
  return fig;
}

// ── IK de 2 ossos (mundo) ──────────────────────────────────────────────
const BAIXO = V(0, -1, 0);
const _a = V(), _u = V(), _w = V(), _m = V(), _e = V(), _d1 = V(), _d2 = V();
const _pq = Q(), _q1 = Q(), _q2 = Q();
function ik(j1, j2, L1, L2, alvo, polo) {
  j1.parent.updateWorldMatrix(true, false);
  j1.getWorldPosition(_a);
  _u.copy(alvo).sub(_a);
  let d = _u.length();
  _u.divideScalar(d || 1);
  d = clamp(d, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-4);
  const ang = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  _w.copy(polo).sub(_a); _w.addScaledVector(_u, -_w.dot(_u));
  if (_w.lengthSq() < 1e-9) _w.set(0, 0, 1); _w.normalize();
  _m.copy(_a).addScaledVector(_u, Math.cos(ang) * L1).addScaledVector(_w, Math.sin(ang) * L1);
  _e.copy(_a).addScaledVector(_u, d);
  _d1.copy(_m).sub(_a).normalize(); _d2.copy(_e).sub(_m).normalize();
  j1.parent.getWorldQuaternion(_pq);
  _q1.setFromUnitVectors(BAIXO, _d1);
  j1.quaternion.copy(_pq).invert().multiply(_q1);
  _q2.setFromUnitVectors(BAIXO, _d2);
  j2.quaternion.copy(_q1).invert().multiply(_q2);
  j1.updateMatrixWorld(true);
}
function quatMundo(j, qMundo) {
  j.parent.updateWorldMatrix(true, false);
  j.parent.getWorldQuaternion(_pq);
  j.quaternion.copy(_pq).invert().multiply(qMundo);
  j.updateMatrixWorld(true);
}
const qPe = (pitch = 0, yaw = 0) => Q().setFromEuler(new THREE.Euler(0, yaw, pitch, 'YZX'));
const qDe = (x, y) => { // base com eixo X local → x, eixo Y local → y (mundo)
  const z = V().crossVectors(x, y).normalize(); const yy = V().crossVectors(z, x).normalize();
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x.clone().normalize(), yy, z));
};

function pernasIK(fig, tornozelos, polos, pes) {
  fig.pernas.forEach((p, i) => {
    ik(p.quadril, p.joelho, L.coxa, L.canela, tornozelos[i], polos[i]);
    quatMundo(p.tornozelo, pes[i]);
  });
}
function bracosIK(fig, maos, polos) {
  fig.bracos.forEach((b, i) => ik(b.ombro, b.cotovelo, L.braco, L.antebraco, maos[i], polos[i]));
}
const local = (obj, x, y, z) => obj.localToWorld(V(x, y, z));
const ombroMundo = (fig, i) => fig.bracos[i].ombro.getWorldPosition(V());
const quadrilMundo = (fig, i) => fig.pernas[i].quadril.getWorldPosition(V());
function pose(fig, pos, rotZ = 0, colunaZ = 0, rotY = 0) {
  fig.resetar();
  fig.raiz.position.copy(pos);
  fig.raiz.rotation.set(0, rotY, rotZ);
  fig.coluna.rotation.set(0, 0, colunaZ);
  fig.raiz.updateMatrixWorld(true);
}
const S = [-1, 1]; // lado esquerdo (−Z), direito (+Z)

// ── Peças de equipamento ───────────────────────────────────────────────
/** Anilha torneada: aro grosso, face rebaixada e cubo central. Eixo ao longo de Z. */
function anilha(R, t, cor = COR.acento) {
  const h = t / 2;
  const m = torneadoLaco([
    [0.026, -h], [0.058, -h], [0.066, -h * 0.55], [R * 0.8, -h * 0.55], [R * 0.88, -h], [R - 0.01, -h], [R, -h * 0.6],
    [R, h * 0.6], [R - 0.01, h], [R * 0.88, h], [R * 0.8, h * 0.55], [0.066, h * 0.55], [0.058, h], [0.026, h], [0.026, -h],
  ], cor);
  m.rotation.x = Math.PI / 2;
  return m;
}
/** Perfil fechado (laço) percorrido: base para fora, aro para cima, topo para dentro, furo para baixo. */
function torneadoLaco(perfil, c, seg = 36) {
  const g = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.computeVertexNormals();
  return mesh(g, c);
}
function barra(comp = 1.5, rDisco = 0.19) {
  const g = new THREE.Group();
  const b = cyl(0.014, 0.014, comp - 0.4, COR.metal, 16); b.rotation.x = Math.PI / 2; g.add(b);
  for (const s of S) {
    const luva = cyl(0.025, 0.025, 0.22, COR.metal, 18); luva.rotation.x = Math.PI / 2; luva.position.z = s * (comp / 2 - 0.11); g.add(luva);
    const d1 = anilha(rDisco, 0.055); d1.position.z = s * (comp / 2 - 0.19); g.add(d1);
    const d2 = anilha(rDisco * 0.72, 0.045); d2.position.z = s * (comp / 2 - 0.135); g.add(d2);
    const tr = cyl(0.034, 0.034, 0.03, COR.escuro, 16); tr.rotation.x = Math.PI / 2; tr.position.z = s * (comp / 2 - 0.235); g.add(tr);
  }
  return g;
}
function halter() {
  const g = new THREE.Group();
  const p = cyl(0.015, 0.015, 0.14, COR.metal, 14); p.rotation.x = Math.PI / 2; g.add(p);
  for (const s of S) {
    const c = cyl(0.05, 0.05, 0.06, COR.acento, 6); c.rotation.x = Math.PI / 2; c.rotation.y = Math.PI / 6; c.position.z = s * 0.1; g.add(c);
    const anel = cyl(0.022, 0.022, 0.012, COR.metal, 14); anel.rotation.x = Math.PI / 2; anel.position.z = s * 0.066; g.add(anel);
  }
  return g;
}
function cabo(cor = COR.escuro, r = 0.006) {
  const m = cyl(r, r, 1, cor, 8);
  m.ligar = (a, b) => {
    const d = V().subVectors(b, a); const len = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    m.scale.set(1, Math.max(len, 1e-4), 1);
  };
  return m;
}
function tubo(a, b, r = 0.025, c = COR.estrutura) { const m = cabo(c, r); m.ligar(a, b); return m; }
function sombra(raio = 0.55) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d'); const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(60,40,45,0.28)'); g.addColorStop(1, 'rgba(60,40,45,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2, raio * 2),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.001; m.scale.set(1.5, 1, 1);
  return m;
}
function banco(x0, x1, alt, larg = 0.3, cor = COR.estofado) {
  const g = new THREE.Group();
  const t = box(x1 - x0, 0.07, larg, cor); t.position.set((x0 + x1) / 2, alt - 0.035, 0); g.add(t);
  for (const x of [x0 + 0.08, x1 - 0.08]) { const p = box(0.05, alt - 0.07, 0.05, COR.estrutura); p.position.set(x, (alt - 0.07) / 2, 0); g.add(p); const pe = box(0.06, 0.03, larg + 0.06, COR.escuro); pe.position.set(x, 0.015, 0); g.add(pe); }
  return g;
}

// ── Exercícios ─────────────────────────────────────────────────────────
// Builds reaproveitados por mais de um exercício (preenchido depois de POSES)
const POR_ID_BUILD = {};
// build(cena, fig) → props;  pose(fig, props, e, t)
const POSES = [
  {
    id: 'agachamento',
    cam: { pos: [3.1, 1.45, 1.9], alvo: [-0.05, 0.82, 0] },
    build(c) { const b = barra(1.55); c.add(b); return { b }; },
    pose(f, P, e) {
      pose(f, V(lerp(0, -0.2, e), lerp(0.93, 0.55, e), 0), -0.12 * e, -(0.12 + 0.42 * e));
      pernasIK(f, S.map(s => V(0.03, 0.07, s * 0.16)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, s * 0.45))), S.map(s => qPe(0, -s * 0.28)));
      f.coluna.updateMatrixWorld(true);
      P.b.position.copy(local(f.coluna, -0.07, 0.47, 0)); f.coluna.getWorldQuaternion(P.b.quaternion);
      bracosIK(f, S.map(s => local(f.coluna, -0.06, 0.47, s * 0.36)), S.map(s => local(f.coluna, -0.45, 0.05, s * 0.6)));
    },
  },
  {
    id: 'legpress',
    cam: { pos: [0.95, 1.6, 3.75], alvo: [0.3, 0.72, 0] },
    build(c) {
      const d = V(1, 1, 0).normalize(), u = V(-1, 1, 0).normalize();
      // assento e encosto
      const g = new THREE.Group(); c.add(g);
      const assento = box(0.42, 0.08, 0.5, COR.estofado); assento.position.set(-0.02, 0.3, 0); assento.rotation.z = 0.35; g.add(assento);
      const encosto = box(0.08, 0.7, 0.5, COR.estofado); encosto.position.set(-0.36, 0.62, 0); encosto.rotation.z = 0.75; g.add(encosto);
      const base = box(1.7, 0.06, 0.7, COR.escuro); base.position.set(0.45, 0.03, 0); g.add(base);
      const ap = box(0.06, 0.28, 0.06, COR.estrutura); ap.position.set(-0.05, 0.14, 0); g.add(ap);
      for (const s of S) {
        g.add(tubo(V(0.07, 0.06, s * 0.3), V(1.32, 1.31, s * 0.3), 0.03));
        g.add(tubo(V(1.32, 0.06, s * 0.3), V(1.32, 1.31, s * 0.3), 0.025, COR.escuro));
        const al = box(0.05, 0.12, 0.05, COR.escuro); al.position.set(0.02, 0.47, s * 0.3); g.add(al);
      }
      const treno = new THREE.Group(); c.add(treno);
      const placa = box(0.04, 0.46, 0.56, COR.acento); treno.add(placa);
      const carro = box(0.1, 0.34, 0.66, COR.acento); carro.position.set(0.07, -0.17, 0); treno.add(carro);
      for (const s of S) {
        const pat = box(0.08, 0.06, 0.06, COR.escuro); pat.position.set(0.07, -0.33, s * 0.3); treno.add(pat);
        const h = cyl(0.025, 0.025, 0.2, COR.escuro, 12); h.rotation.x = Math.PI / 2; h.position.set(0.1, -0.12, s * 0.42); treno.add(h);
        const disco = cyl(0.14, 0.14, 0.045, COR.acento, 24); disco.rotation.x = Math.PI / 2; disco.position.set(0.1, -0.12, s * 0.47); treno.add(disco);
      }
      treno.quaternion.copy(qDe(d, u)); // X local → d (perpendicular à placa), Y local → u
      return { treno, d, u };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.42, 0), 0.78, 0.05);
      const h = quadrilMundo(f, 1); h.z = 0;
      const dist = lerp(0.78, 0.45, e);
      const placa = h.clone().addScaledVector(P.d, dist).add(V(0, 0.06, 0));
      P.treno.position.copy(placa);
      const qp = qDe(P.u, P.d.clone().negate());
      pernasIK(f, S.map(s => placa.clone().addScaledVector(P.d, -0.095).addScaledVector(P.u, 0.0).add(V(0, 0, s * 0.15))),
        S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.2, 1, s * 0.35))), S.map(() => qp));
      bracosIK(f, S.map(s => V(0.06, 0.47, s * 0.3)), S.map(s => ombroMundo(f, (s + 1) / 2).add(V(-0.1, -0.6, s * 0.5))));
    },
  },
  {
    id: 'extensora',
    cam: { pos: [1.2, 1.25, 3.2], alvo: [0.3, 0.72, 0] },
    build(c) { return maquinaSentada(c, 'extensora'); },
    pose(f, P, e) { poseSentadoCadeira(f, P, lerp(-1.5, -0.08, e), +1); },
  },
  {
    id: 'flexora',
    cam: { pos: [1.2, 1.25, 3.2], alvo: [0.3, 0.72, 0] },
    build(c) { return maquinaSentada(c, 'flexora'); },
    pose(f, P, e) { poseSentadoCadeira(f, P, lerp(-0.12, -1.65, e), -1); },
  },
  {
    id: 'supino',
    cam: { pos: [2.3, 1.95, 1.9], alvo: [-0.22, 0.62, 0] },
    build(c) {
      c.add(banco(-0.98, 0.28, 0.43, 0.3));
      for (const s of S) { c.add(tubo(V(-0.4, 0, s * 0.56), V(-0.4, 1.25, s * 0.56), 0.025)); const g = box(0.08, 0.04, 0.05, COR.escuro); g.position.set(-0.36, 1.06, s * 0.56); c.add(g); const p = box(0.4, 0.03, 0.06, COR.escuro); p.position.set(-0.4, 0.015, s * 0.56); c.add(p); }
      const b = barra(1.6); c.add(b); return { b };
    },
    pose(f, P, e) {
      pose(f, V(0.05, 0.535, 0), Math.PI / 2, 0);
      pernasIK(f, S.map(s => V(0.62, 0.07, s * 0.26)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.4, 1, s * 0.3))), S.map(s => qPe(0, -s * 0.2)));
      const y = lerp(1.02, 0.72, e), x = lerp(-0.37, -0.28, e);
      P.b.position.set(x, y, 0); P.b.quaternion.identity();
      bracosIK(f, S.map(s => V(x, y, s * 0.34)), S.map(s => ombroMundo(f, (s + 1) / 2).add(V(0.15, -0.5, s * 0.7))));
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)));
    },
  },
  {
    id: 'remada',
    cam: { pos: [0.85, 1.25, 3.4], alvo: [0.38, 0.6, 0], alt: 2.35 },
    build(c) {
      c.add(banco(-0.35, 0.3, 0.38, 0.34));
      const col = box(0.12, 1.1, 0.3, COR.estrutura); col.position.set(1.02, 0.55, 0); c.add(col);
      const pl = box(0.04, 0.3, 0.42, COR.escuro); pl.position.set(0.84, 0.3, 0); pl.rotation.z = 0.25; c.add(pl);
      const base = box(1.5, 0.05, 0.45, COR.escuro); base.position.set(0.35, 0.025, 0); c.add(base);
      const roda = cyl(0.05, 0.05, 0.04, COR.escuro, 16); roda.rotation.x = Math.PI / 2; roda.position.set(0.95, 0.62, 0); c.add(roda);
      const pega = new THREE.Group(); const t = box(0.04, 0.04, 0.2, COR.acento); pega.add(t); for (const s of S) { const h = cyl(0.016, 0.016, 0.12, COR.acento, 10); h.position.set(-0.02, -0.04, s * 0.09); h.rotation.z = 0.4; pega.add(h); } c.add(pega);
      const fio = cabo(); c.add(fio);
      return { pega, fio, roda: V(0.92, 0.62, 0) };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.48, 0), 0, lerp(-0.38, 0.1, e));
      const qp = qPe(Math.PI / 2 - 0.25, 0);
      pernasIK(f, S.map(s => V(0.73, 0.33, s * 0.12)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.3, 1, s * 0.2))), S.map(() => qp));
      const m = V(lerp(0.6, 0.22, e), lerp(0.66, 0.68, e), 0);
      P.pega.position.copy(m);
      bracosIK(f, S.map(s => m.clone().add(V(-0.02, -0.04, s * 0.09))), S.map(s => ombroMundo(f, (s + 1) / 2).add(V(-0.6, -0.25, s * 0.35))));
      P.fio.ligar(P.roda, m.clone().add(V(0.02, 0, 0)));
    },
  },
  {
    id: 'puxada',
    cam: { pos: [2.9, 1.45, 2.5], alvo: [0.0, 1.1, 0] },
    build(c) {
      const assento = box(0.4, 0.08, 0.42, COR.estofado); assento.position.set(0, 0.44, 0); c.add(assento);
      const rolo = cyl(0.06, 0.06, 0.5, COR.estofado, 16); rolo.rotation.x = Math.PI / 2; rolo.position.set(0.32, 0.72, 0); c.add(rolo);
      c.add(tubo(V(0.2, 0, 0), V(0.2, 0.44, 0), 0.03));
      c.add(tubo(V(-0.42, 0, 0), V(-0.42, 2.2, 0), 0.05));
      c.add(tubo(V(-0.42, 2.2, 0), V(0.12, 2.2, 0), 0.04));
      c.add(tubo(V(0.2, 0.72, 0), V(0.32, 0.72, 0), 0.025));
      c.add(tubo(V(0.2, 0.44, 0), V(0.2, 0.72, 0), 0.025));
      const base = box(1.0, 0.04, 0.5, COR.escuro); base.position.set(-0.05, 0.02, 0); c.add(base);
      const b = new THREE.Group(); const bb = cyl(0.016, 0.016, 1.15, COR.acento, 12); bb.rotation.x = Math.PI / 2; b.add(bb);
      for (const s of S) { const p = cyl(0.016, 0.016, 0.12, COR.acento, 10); p.rotation.x = Math.PI / 2 + s * 0.6; p.position.set(0, -0.03, s * 0.6); b.add(p); }
      c.add(b); const fio = cabo(); c.add(fio);
      return { b, fio };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.56, 0), 0, 0.12 + 0.08 * e);
      pernasIK(f, S.map(s => V(0.5, 0.07, s * 0.16)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0.3, s * 0.25))), S.map(() => qPe()));
      const m = V(lerp(0.02, 0.1, e), lerp(1.43, 1.08, e), 0);
      P.b.position.copy(m);
      bracosIK(f, S.map(s => m.clone().add(V(0, 0, s * 0.38))), S.map(s => ombroMundo(f, (s + 1) / 2).add(V(-0.2, -0.5, s * 0.8))));
      P.fio.ligar(m, V(0.12, 2.2, 0));
    },
  },
  {
    id: 'desenvolvimento',
    cam: { pos: [3.0, 1.45, 1.6], alvo: [0, 1.0, 0] },
    build(c) {
      const a = box(0.4, 0.08, 0.42, COR.estofado); a.position.set(0.02, 0.44, 0); c.add(a);
      const enc = box(0.08, 0.72, 0.36, COR.estofado); enc.position.set(-0.17, 0.86, 0); enc.rotation.z = 0.06; c.add(enc);
      c.add(tubo(V(0, 0, 0), V(0, 0.42, 0), 0.03)); c.add(tubo(V(-0.22, 0, 0), V(-0.22, 0.6, 0), 0.03));
      const base = box(0.7, 0.04, 0.4, COR.escuro); base.position.set(-0.05, 0.02, 0); c.add(base);
      const hs = S.map(() => { const h = halter(); c.add(h); return h; });
      return { hs };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.54, 0), 0, 0.06);
      pernasIK(f, S.map(s => V(0.46, 0.07, s * 0.2)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0.3, s * 0.35))), S.map(s => qPe(0, -s * 0.2)));
      const maos = S.map(s => V(lerp(0.04, 0.02, e), lerp(1.12, 1.5, e), s * lerp(0.37, 0.2, e)));
      maos.forEach((m, i) => { P.hs[i].position.copy(m); P.hs[i].quaternion.identity(); });
      bracosIK(f, maos, S.map(s => ombroMundo(f, (s + 1) / 2).add(V(-0.05, -0.35, s * 0.8))));
    },
  },
  {
    id: 'rosca',
    cam: { pos: [2.2, 1.35, 2.7], alvo: [0.08, 0.95, 0] },
    build(c) { const hs = S.map(() => { const h = halter(); c.add(h); return h; }); return { hs }; },
    pose(f, P, e) {
      pose(f, V(0, 0.93, 0), 0, 0);
      pernasIK(f, S.map(s => V(0.0, 0.07, s * 0.13)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(s => qPe(0, -s * 0.1)));
      const th = lerp(0.15, 2.35, e);
      const maos = S.map((s, i) => { const o = ombroMundo(f, i); const cot = o.clone().add(V(0.03, -0.27, s * 0.03)); return cot.add(V(Math.sin(th) * 0.25, -Math.cos(th) * 0.25, 0)); });
      maos.forEach((m, i) => { P.hs[i].position.copy(m); P.hs[i].quaternion.identity(); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.6, -0.27, s * 0.05))));
    },
  },
  {
    id: 'triceps',
    cam: { pos: [1.9, 1.45, 3.0], alvo: [0.2, 1.0, 0], alt: 2.3 },
    build(c) {
      c.add(tubo(V(0.62, 0, 0), V(0.62, 2.15, 0), 0.06));
      c.add(tubo(V(0.62, 2.1, 0), V(0.42, 2.1, 0), 0.03));
      const base = box(0.4, 0.04, 0.5, COR.escuro); base.position.set(0.62, 0.02, 0); c.add(base);
      const fio = cabo(); c.add(fio);
      const cordas = S.map(() => { const k = cabo(COR.acento, 0.014); c.add(k); return k; });
      const no = sph(0.025, COR.acento, 10, 8); c.add(no);
      return { fio, cordas, no };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.93, 0), 0, -0.2);
      pernasIK(f, S.map(s => V(0.0, 0.07, s * 0.14)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(() => qPe()));
      f.coluna.updateMatrixWorld(true);
      const ph = lerp(2.0, 0.12, e);
      const maos = S.map(s => { const cot = local(f.coluna, 0.07, 0.17, s * 0.2); return cot.add(V(Math.sin(ph) * 0.25, -Math.cos(ph) * 0.25, -s * 0.04 + s * 0.05 * e)); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.6, -0.2, s * 0.1))));
      const meio = maos[0].clone().add(maos[1]).multiplyScalar(0.5);
      const no = meio.clone().lerp(V(0.42, 2.1, 0), 0.12 / meio.distanceTo(V(0.42, 2.1, 0)));
      P.no.position.copy(no);
      maos.forEach((m, i) => P.cordas[i].ligar(no, m.clone().add(V(0, -0.03, 0))));
      P.fio.ligar(no, V(0.42, 2.1, 0));
    },
  },
  {
    id: 'lateral',
    cam: { pos: [3.4, 1.45, 0.9], alvo: [0, 1.12, 0] },
    build(c) { const hs = S.map(() => { const h = halter(); c.add(h); return h; }); return { hs }; },
    pose(f, P, e) {
      pose(f, V(0, 0.93, 0), 0, -0.04);
      pernasIK(f, S.map(s => V(0.0, 0.07, s * 0.14)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(s => qPe(0, -s * 0.1)));
      const a = lerp(0.12, 1.45, e);
      const maos = S.map((s, i) => ombroMundo(f, i).add(V(0.07, -Math.cos(a) * 0.49, s * Math.sin(a) * 0.49)));
      maos.forEach((m, i) => { P.hs[i].position.copy(m); P.hs[i].quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.5, -0.1, s * 0.25))));
    },
  },
  {
    id: 'voador',
    cam: { pos: [2.7, 2.0, 1.4], alvo: [0.08, 0.98, 0] },
    build(c) {
      const a = box(0.4, 0.08, 0.42, COR.estofado); a.position.set(0.02, 0.44, 0); c.add(a);
      const enc = box(0.08, 0.8, 0.4, COR.estofado); enc.position.set(-0.17, 0.9, 0); c.add(enc);
      c.add(tubo(V(-0.3, 0, 0), V(-0.3, 1.75, 0), 0.05)); c.add(tubo(V(-0.3, 1.72, 0), V(0, 1.72, 0), 0.03));
      c.add(tubo(V(0, 0, 0), V(0, 0.42, 0), 0.03));
      const base = box(0.8, 0.04, 0.5, COR.escuro); base.position.set(-0.1, 0.02, 0); c.add(base);
      const pegas = S.map(() => { const p = cyl(0.03, 0.03, 0.24, COR.acento, 14); c.add(p); return p; });
      const hastes = S.map(() => { const h = cabo(COR.escuro, 0.014); c.add(h); return h; });
      return { pegas, hastes };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.55, 0), 0, 0.02);
      pernasIK(f, S.map(s => V(0.46, 0.07, s * 0.2)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0.3, s * 0.35))), S.map(s => qPe(0, -s * 0.2)));
      const b = lerp(1.3, 0.12, e);
      const maos = S.map((s, i) => { const o = ombroMundo(f, i); return V(o.x + 0.02 + Math.cos(b) * 0.4, o.y - 0.02, s * (0.1 + Math.sin(b) * 0.42)); });
      maos.forEach((m, i) => { P.pegas[i].position.copy(m); P.hastes[i].ligar(V(-0.0, 1.72, S[i] * 0.16), m.clone().add(V(0, 0.11, 0))); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.1, -0.6, s * 0.35))));
    },
  },
  {
    id: 'stiff',
    cam: { pos: [2.6, 1.25, 2.3], alvo: [0.05, 0.75, 0] },
    build(c) { const b = barra(1.55); c.add(b); return { b }; },
    pose(f, P, e) {
      pose(f, V(lerp(0, -0.15, e), lerp(0.93, 0.89, e), 0), -0.95 * e, -0.28 * e);
      pernasIK(f, S.map(s => V(0.0, 0.07, s * 0.13)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(() => qPe()));
      f.coluna.updateMatrixWorld(true);
      const om = S.map((s, i) => ombroMundo(f, i));
      const m = V((om[0].x + om[1].x) / 2 + 0.03, (om[0].y + om[1].y) / 2 - 0.49, 0);
      P.b.position.copy(m); P.b.quaternion.identity();
      bracosIK(f, S.map(s => m.clone().add(V(0, 0, s * 0.22))), S.map((s, i) => om[i].clone().add(V(-0.5, 0, s * 0.2))));
    },
  },
  {
    id: 'pelvica',
    cam: { pos: [1.6, 1.35, 2.9], alvo: [-0.05, 0.4, 0] },
    build(c) {
      const bc = box(0.36, 0.42, 1.0, COR.estofado); bc.position.set(-0.62, 0.21, 0); c.add(bc);
      const b = barra(1.45, 0.16); c.add(b);
      const m = box(0.06, 0.06, 0.24, COR.chao); m.visible = false; c.add(m);
      return { b };
    },
    pose(f, P, e) {
      const C = V(-0.44, 0.5, 0);
      const y = lerp(0.24, 0.52, e);
      const x = C.x + Math.sqrt(Math.max(0, L.tronco * L.tronco - (y - C.y) ** 2));
      const dir = C.clone().sub(V(x, y, 0));
      pose(f, V(x, y, 0), Math.atan2(-dir.x, dir.y), 0);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, Math.atan2(-dir.x, dir.y) * 0.55)));
      pernasIK(f, S.map(s => V(0.42, 0.07, s * 0.17)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.3, 1, s * 0.4))), S.map(s => qPe(0, -s * 0.15)));
      const bp = local(f.raiz, 0.15, 0.0, 0);
      P.b.position.copy(bp); P.b.quaternion.identity();
      bracosIK(f, S.map(s => bp.clone().add(V(0, 0.015, s * 0.3))), S.map((s, i) => ombroMundo(f, i).add(V(0.1, -0.3, s * 0.6))));
    },
  },
  {
    id: 'afundo',
    cam: { pos: [0.6, 1.25, 3.5], alvo: [-0.1, 0.7, 0] },
    build(c) { const hs = S.map(() => { const h = halter(); c.add(h); return h; }); return { hs }; },
    pose(f, P, e) {
      pose(f, V(-0.1, lerp(0.75, 0.47, e), 0), 0, 0.02);
      const p = lerp(0.55, 0.85, e);
      const ponta = V(-0.48, 0.03, 0.11);
      const tornTras = V(ponta.x - 0.14 * Math.cos(p), ponta.y + 0.14 * Math.sin(p) + 0.05, ponta.z);
      pernasIK(f, [V(0.27, 0.07, -0.11), tornTras],
        [quadrilMundo(f, 0).add(V(1, 0, -0.1)), quadrilMundo(f, 1).add(V(1, -0.6, 0.05))],
        [qPe(0, 0.05), qPe(-p, 0)]);
      const maos = S.map((s, i) => ombroMundo(f, i).add(V(0.0, -0.5, s * 0.06)));
      maos.forEach((m, i) => { P.hs[i].position.copy(m); P.hs[i].quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.6, -0.2, s * 0.15))));
    },
  },
  {
    id: 'panturrilha',
    cam: { pos: [1.5, 1.25, 3.4], alvo: [0.12, 0.88, 0] },
    build(c) {
      const deg = box(0.36, 0.12, 0.6, COR.acento); deg.position.set(0.28, 0.06, 0); deg.material = mat(COR.escuro); c.add(deg);
      for (const s of S) c.add(tubo(V(0.48, 0, s * 0.28), V(0.48, 1.08, s * 0.28), 0.022));
      c.add(tubo(V(0.48, 1.06, -0.32), V(0.48, 1.06, 0.32), 0.022));
      return {};
    },
    pose(f, P, e) {
      const p = lerp(-0.28, 0.5, e);
      const ponta = V(0.16, 0.12, 0); // apoio da ponta do pé na borda do degrau
      const torn = V(ponta.x - 0.13 * Math.cos(p) + 0.065 * Math.sin(p), ponta.y + 0.13 * Math.sin(p) + 0.065 * Math.cos(p), 0);
      pose(f, V(torn.x - 0.02, torn.y + 0.855, 0), 0, 0.03);
      pernasIK(f, S.map(s => torn.clone().setZ(s * 0.12)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(() => qPe(-p, 0)));
      bracosIK(f, S.map(s => V(0.47, 1.07, s * 0.24)), S.map((s, i) => ombroMundo(f, i).add(V(0, -0.6, s * 0.5))));
    },
  },
  {
    id: 'abdominal',
    cam: { pos: [0.4, 1.05, 3.0], alvo: [-0.08, 0.25, 0] },
    build(c) { const t = box(1.6, 0.015, 0.6, COR.chao); t.position.set(0, 0.008, 0); c.add(t); return {}; },
    pose(f, P, e) {
      pose(f, V(0.02, 0.12, 0), Math.PI / 2, -0.62 * e);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 - 0.85 * e - 0.2)));
      pernasIK(f, S.map(s => V(0.48, 0.075, s * 0.12)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.3, 1, s * 0.2))), S.map(() => qPe()));
      f.coluna.updateMatrixWorld(true);
      bracosIK(f, S.map(s => local(f.coluna, -0.08, 0.63, s * 0.09)), S.map(s => local(f.coluna, 0.0, 0.55, s * 0.7)));
    },
  },
  {
    id: 'prancha',
    cam: { pos: [0.45, 1.1, 3.1], alvo: [-0.05, 0.26, 0] },
    build(c) { const t = box(1.9, 0.015, 0.6, COR.chao); t.position.set(-0.1, 0.008, 0); c.add(t); return {}; },
    pose(f, P, e, t) {
      const resp = Math.sin(t * 1.6) * 0.006;
      pose(f, V(0, 0.33 + resp, 0), -Math.PI / 2 + 0.05, 0.02);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2 + 0.25)));
      pernasIK(f, S.map(s => V(-0.85, 0.16, s * 0.1)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0, 1, 0))), S.map(() => qPe(-Math.PI / 2 + 0.1, 0)));
      bracosIK(f, S.map((s, i) => ombroMundo(f, i).setY(0.05).add(V(0.24, 0, -s * 0.04))), S.map((s, i) => ombroMundo(f, i).add(V(-0.05, -1, 0))));
    },
  },
  // ── Novas (dez/2026): movimentos que antes caíam na animação de nome parecido ──
  {
    id: 'crucifixo_inverso',
    cam: { pos: [-2.2, 1.75, 2.1], alvo: [0.1, 0.95, 0], alt: 1.45 },
    build(c) {
      const a = box(0.4, 0.08, 0.42, COR.estofado); a.position.set(0.02, 0.44, 0); c.add(a);
      const pad = box(0.08, 0.5, 0.34, COR.estofado); pad.position.set(0.19, 0.95, 0); c.add(pad);
      c.add(tubo(V(0.3, 0, 0), V(0.3, 0.95, 0), 0.03)); c.add(tubo(V(0.23, 0.95, 0), V(0.3, 0.95, 0), 0.025));
      c.add(tubo(V(0, 0, 0), V(0, 0.42, 0), 0.03));
      c.add(tubo(V(0.68, 0, 0), V(0.68, 1.75, 0), 0.05)); c.add(tubo(V(0.68, 1.72, 0), V(0.3, 1.72, 0), 0.03));
      const base = box(0.95, 0.04, 0.5, COR.escuro); base.position.set(0.3, 0.02, 0); c.add(base);
      const pegas = S.map(() => { const p = cyl(0.03, 0.03, 0.24, COR.acento, 14); c.add(p); return p; });
      const hastes = S.map(() => { const h = cabo(COR.escuro, 0.014); c.add(h); return h; });
      return { pegas, hastes };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.55, 0), 0, -0.1);
      pernasIK(f, S.map(s => V(0.46, 0.07, s * 0.2)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0.3, s * 0.35))), S.map(s => qPe(0, -s * 0.2)));
      const b = lerp(0.22, 1.42, e);
      const maos = S.map((s, i) => { const o = ombroMundo(f, i); return V(o.x + 0.02 + Math.cos(b) * 0.5, o.y - 0.04, s * (0.13 + Math.sin(b) * 0.46)); });
      maos.forEach((m, i) => { P.pegas[i].position.copy(m); P.hastes[i].ligar(V(0.32, 1.72, S[i] * 0.14), m.clone().add(V(0, 0.11, 0))); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.3, 0.15, s * 1))));
    },
  },
  {
    id: 'elevacao_frontal',
    cam: { pos: [2.1, 1.5, 2.7], alvo: [0.12, 1.1, 0] },
    build(c) { const hs = S.map(() => { const h = halter(); c.add(h); return h; }); return { hs }; },
    pose(f, P, e) {
      pose(f, V(0, 0.93, 0), 0, -0.03);
      pernasIK(f, S.map(s => V(0.0, 0.07, s * 0.14)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(s => qPe(0, -s * 0.1)));
      const a = lerp(0.14, 1.5, e);
      const maos = S.map((s, i) => ombroMundo(f, i).add(V(Math.sin(a) * 0.49, -Math.cos(a) * 0.49, -s * 0.03)));
      maos.forEach((m, i) => { P.hs[i].position.copy(m); P.hs[i].quaternion.identity(); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.1, -0.4, s * 0.9))));
    },
  },
  {
    id: 'abdutora',
    cam: { pos: [2.55, 1.75, 1.35], alvo: [0.22, 0.6, 0] },
    build(c) { return maquinaAbdutora(c); },
    pose(f, P, e) { poseAbdutora(f, P, lerp(0.07, 0.6, e), +1); },
  },
  {
    id: 'adutora',
    cam: { pos: [2.55, 1.75, 1.35], alvo: [0.22, 0.6, 0] },
    build(c) { return maquinaAbdutora(c); },
    pose(f, P, e) { poseAbdutora(f, P, lerp(0.62, 0.08, e), -1); },
  },
  {
    id: 'remada_curvada',
    cam: { pos: [1.85, 1.4, 2.75], alvo: [0.0, 0.74, 0], alt: 0.12 },
    build(c) { const b = barra(1.5, 0.17); c.add(b); return { b }; },
    pose(f, P, e) {
      pose(f, V(-0.14, 0.84, 0), -0.95, -0.12);
      pernasIK(f, S.map(s => V(0.04, 0.07, s * 0.15)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, s * 0.2))), S.map(s => qPe(0, -s * 0.1)));
      f.coluna.updateMatrixWorld(true);
      const om = S.map((s, i) => ombroMundo(f, i));
      const pend = V((om[0].x + om[1].x) / 2 + 0.03, (om[0].y + om[1].y) / 2 - 0.5, 0);
      const ventre = local(f.coluna, 0.2, 0.12, 0); ventre.z = 0;
      const m = pend.clone().lerp(ventre, e);
      P.b.position.copy(m); P.b.quaternion.identity();
      bracosIK(f, S.map(s => m.clone().add(V(0, 0, s * 0.23))), S.map((s, i) => om[i].clone().add(V(-0.7, 0.5, s * 0.35))));
    },
  },
  {
    id: 'remada_alta',
    cam: { pos: [2.6, 1.45, 1.9], alvo: [0.05, 1.05, 0] },
    build(c) { const b = barra(1.3, 0.14); c.add(b); return { b }; },
    pose(f, P, e) {
      pose(f, V(0, 0.93, 0), 0, -0.04);
      pernasIK(f, S.map(s => V(0.0, 0.07, s * 0.14)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, 0))), S.map(s => qPe(0, -s * 0.1)));
      const m = V(lerp(0.15, 0.13, e), lerp(0.74, 1.3, e), 0);
      P.b.position.copy(m); P.b.quaternion.identity();
      bracosIK(f, S.map(s => m.clone().add(V(0, 0, s * 0.11))), S.map((s, i) => ombroMundo(f, i).add(V(-0.15, 0.4, s * 1))));
    },
  },
  {
    id: 'supino_inclinado',
    cam: { pos: [2.2, 2.0, 2.0], alvo: [-0.1, 0.85, 0] },
    build(c) {
      const as = box(0.42, 0.08, 0.32, COR.estofado); as.position.set(0.08, 0.44, 0); as.rotation.z = 0.12; c.add(as);
      const enc = box(0.85, 0.08, 0.3, COR.estofado); enc.position.set(-0.34, 0.74, 0); enc.rotation.z = -0.62; c.add(enc);
      c.add(tubo(V(0.08, 0, 0), V(0.08, 0.4, 0), 0.03)); c.add(tubo(V(-0.45, 0, 0), V(-0.45, 0.66, 0), 0.03));
      const base = box(1.1, 0.04, 0.4, COR.escuro); base.position.set(-0.2, 0.02, 0); c.add(base);
      for (const s of S) { c.add(tubo(V(-0.7, 0, s * 0.56), V(-0.7, 1.55, s * 0.56), 0.025)); const g = box(0.08, 0.04, 0.05, COR.escuro); g.position.set(-0.66, 1.4, s * 0.56); c.add(g); }
      const b = barra(1.6); c.add(b); return { b };
    },
    pose(f, P, e) {
      pose(f, V(0.04, 0.55, 0), 0.92, 0);
      pernasIK(f, S.map(s => V(0.6, 0.07, s * 0.24)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.5, 1, s * 0.3))), S.map(s => qPe(0, -s * 0.2)));
      f.coluna.updateMatrixWorld(true);
      const om = S.map((s, i) => ombroMundo(f, i)); const meio = om[0].clone().add(om[1]).multiplyScalar(0.5);
      const baixo = local(f.coluna, 0.17, 0.36, 0); baixo.z = 0;
      const alto = V(meio.x + 0.06, meio.y + 0.5, 0);
      const m = alto.clone().lerp(baixo, e);
      P.b.position.copy(m); P.b.quaternion.identity();
      bracosIK(f, S.map(s => m.clone().add(V(0, 0, s * 0.33))), S.map((s, i) => om[i].clone().add(V(0.1, -0.5, s * 0.8))));
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, 0.55)));
    },
  },
  {
    id: 'mesa_flexora',
    cam: { pos: [0.1, 1.45, 3.3], alvo: [-0.12, 0.62, 0], alt: 0.95 },
    build(c) {
      const t = box(1.1, 0.08, 0.42, COR.estofado); t.position.set(0.17, 0.53, 0); c.add(t);
      c.add(tubo(V(0.6, 0, 0), V(0.6, 0.49, 0), 0.035)); c.add(tubo(V(-0.25, 0, 0), V(-0.25, 0.49, 0), 0.035));
      const base = box(1.4, 0.04, 0.5, COR.escuro); base.position.set(0.05, 0.02, 0); c.add(base);
      for (const s of S) { const pg = cyl(0.018, 0.018, 0.12, COR.escuro, 10); pg.rotation.x = Math.PI / 2; pg.position.set(0.62, 0.45, s * 0.25); c.add(pg); }
      c.add(tubo(V(-0.44, 0, 0.3), V(-0.44, 0.6, 0.3), 0.03));
      const eixo = cyl(0.04, 0.04, 0.08, COR.escuro, 16); eixo.rotation.x = Math.PI / 2; eixo.position.set(-0.44, 0.6, 0.3); c.add(eixo);
      const rolo = cyl(0.06, 0.06, 0.36, COR.acento, 18); rolo.rotation.x = Math.PI / 2; c.add(rolo);
      const alav = cabo(COR.acento, 0.022); c.add(alav); const lig = cabo(COR.acento, 0.02); c.add(lig);
      return { rolo, alav, lig, eixo: V(-0.44, 0.6, 0.3) };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.665, 0), -Math.PI / 2, 0);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2 + 0.35)));
      const th = lerp(0.06, 1.85, e);
      for (const p of f.pernas) { p.quadril.rotation.set(0, 0, 0.04); p.joelho.rotation.set(0, 0, -th); p.tornozelo.rotation.set(0, 0, 0.2); }
      f.raiz.updateMatrixWorld(true);
      const pts = f.pernas.map(p => local(p.joelho, -0.075, -0.33, 0));
      const c = pts[0].clone().add(pts[1]).multiplyScalar(0.5);
      P.rolo.position.copy(c);
      const ponta = c.clone().setZ(0.3);
      P.alav.ligar(P.eixo, ponta); P.lig.ligar(c.clone().setZ(0.18), ponta);
      bracosIK(f, S.map(s => V(0.62, 0.45, s * 0.25)), S.map((s, i) => ombroMundo(f, i).add(V(0, 0.4, s * 1))));
    },
  },
  {
    id: 'triceps_testa',
    cam: { pos: [2.0, 1.9, 2.2], alvo: [-0.3, 0.78, 0] },
    build(c) { c.add(banco(-0.98, 0.28, 0.43, 0.3)); const b = barra(1.15, 0.11); c.add(b); return { b }; },
    pose(f, P, e) {
      pose(f, V(0.05, 0.535, 0), Math.PI / 2, 0);
      pernasIK(f, S.map(s => V(0.62, 0.07, s * 0.26)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.4, 1, s * 0.3))), S.map(s => qPe(0, -s * 0.2)));
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)));
      const om = S.map((s, i) => ombroMundo(f, i));
      const cot = om.map((o, i) => o.clone().add(V(-0.07, 0.26, -S[i] * 0.05)));
      const ph = lerp(0.12, 2.05, e);
      const maos = cot.map(c0 => c0.clone().add(V(-Math.sin(ph) * 0.25, Math.cos(ph) * 0.25, 0)));
      const m = maos[0].clone().add(maos[1]).multiplyScalar(0.5);
      P.b.position.copy(m); P.b.quaternion.identity();
      bracosIK(f, maos, cot.map(c0 => c0.clone().add(V(0.3, 0.5, 0))));
    },
  },
  {
    id: 'abdominal_infra',
    cam: { pos: [0.5, 1.15, 3.1], alvo: [0.15, 0.32, 0] },
    build(c) { const t = box(1.8, 0.015, 0.6, COR.chao); t.position.set(0.05, 0.008, 0); c.add(t); return {}; },
    pose(f, P, e) {
      pose(f, V(0.02, 0.12, 0), Math.PI / 2, 0);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 - 0.15)));
      const a = lerp(0.12, 1.42, e);
      const dir = V(Math.cos(a), Math.sin(a), 0), cima = V(-Math.sin(a), Math.cos(a), 0);
      pernasIK(f, S.map((s, i) => quadrilMundo(f, i).addScaledVector(dir, 0.81).add(V(0, 0, -s * 0.03))),
        S.map((s, i) => quadrilMundo(f, i).addScaledVector(dir, 0.4).addScaledVector(cima, 1)),
        S.map(() => qPe(a + Math.PI / 2 - 0.45, 0)));
      bracosIK(f, S.map(s => V(0.12, 0.04, s * 0.24)), S.map((s, i) => ombroMundo(f, i).add(V(0, 1, s * 0.4))));
    },
  },
  {
    id: 'gluteo_coice',
    cam: { pos: [0.35, 1.25, 3.2], alvo: [-0.08, 0.45, 0], alt: 0.6 },
    build(c) {
      const t = box(1.6, 0.015, 0.7, COR.chao); t.position.set(-0.05, 0.008, 0); c.add(t);
      const can = cyl(0.05, 0.05, 0.09, COR.acento, 18); c.add(can);
      return { can };
    },
    pose(f, P, e, t) {
      pose(f, V(-0.22, 0.52, 0), -Math.PI / 2 + 0.16, 0);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2 + 0.5)));
      const h = S.map((s, i) => quadrilMundo(f, i));
      // perna de apoio (esquerda): joelho no chão sob o quadril, canela para trás
      const apoio = h[0].clone().setY(0).add(V(-0.39, 0.075, 0));
      // perna que trabalha (direita): joelho a 90°, coxa vai para trás e para cima
      const bt = lerp(0.05, 1.65, e);
      const dir = V(-Math.sin(bt), -Math.cos(bt), 0), can = V(-Math.cos(bt), Math.sin(bt), 0);
      const joelho = h[1].clone().addScaledVector(dir, L.coxa);
      const torn = joelho.clone().addScaledVector(can, L.canela);
      pernasIK(f, [apoio, torn],
        [h[0].clone().add(V(0.3, -1, 0)), joelho.clone().addScaledVector(dir, 1).addScaledVector(can, -1)],
        [qPe(Math.PI - 0.15, 0), qPe(Math.atan2(Math.cos(bt), Math.sin(bt)), 0)]);
      f.pernas[1].tornozelo.getWorldPosition(P.can.position); P.can.position.addScaledVector(can, -0.05);
      P.can.quaternion.setFromUnitVectors(V(0, 1, 0), can);
      bracosIK(f, S.map((s, i) => ombroMundo(f, i).setY(0.045).add(V(0.03, 0, -s * 0.02))), S.map((s, i) => ombroMundo(f, i).add(V(-0.6, 0, s * 0.3))));
    },
  },
  {
    id: 'panturrilha_leg',
    cam: { pos: [0.95, 1.6, 3.75], alvo: [0.3, 0.72, 0] },
    build(c) { return POR_ID_BUILD.legpress(c); },
    pose(f, P, e) {
      pose(f, V(0, 0.42, 0), 0.78, 0.05);
      const h = quadrilMundo(f, 1); h.z = 0;
      // joelhos quase estendidos e fixos; a ponta do pé empurra a placa (só o tornozelo trabalha)
      const p = lerp(-0.3, 0.42, e);
      const dist = 0.71 + 0.13 * Math.sin(p) + 0.04;
      const placa = h.clone().addScaledVector(P.d, dist).add(V(0, 0.06, 0));
      P.treno.position.copy(placa);
      const giro = Q().setFromAxisAngle(V(0, 0, 1), -p);
      const qp = qDe(P.u, P.d.clone().negate()).premultiply(giro);
      const ponta = placa.clone().addScaledVector(P.d, -0.03).addScaledVector(P.u, -0.17);
      const calc = P.u.clone().applyQuaternion(giro);
      pernasIK(f, S.map(s => ponta.clone().addScaledVector(calc, -0.13).addScaledVector(P.d.clone().applyQuaternion(giro), -0.065).add(V(0, 0, s * 0.15))),
        S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(0.2, 1, s * 0.35))), S.map(() => qp));
      bracosIK(f, S.map(s => V(0.06, 0.47, s * 0.3)), S.map(s => ombroMundo(f, (s + 1) / 2).add(V(-0.1, -0.6, s * 0.5))));
    },
  },
  {
    id: 'triceps_frances',
    cam: { pos: [2.4, 1.55, 2.3], alvo: [-0.05, 1.2, 0] },
    build(c) {
      c.add(tubo(V(-0.62, 0, 0), V(-0.62, 2.15, 0), 0.06));
      const base = box(0.4, 0.04, 0.5, COR.escuro); base.position.set(-0.62, 0.02, 0); c.add(base);
      const roda = cyl(0.05, 0.05, 0.04, COR.escuro, 16); roda.rotation.x = Math.PI / 2; roda.position.set(-0.55, 0.3, 0); c.add(roda);
      const fio = cabo(); c.add(fio);
      const cordas = S.map(() => { const k = cabo(COR.acento, 0.014); c.add(k); return k; });
      const no = sph(0.025, COR.acento, 10, 8); c.add(no);
      return { fio, cordas, no, polia: V(-0.55, 0.3, 0) };
    },
    pose(f, P, e) {
      // de costas para a polia baixa, cotovelos apontando para cima ao lado da cabeça
      pose(f, V(0.05, 0.93, 0), 0, -0.18);
      pernasIK(f, [V(0.28, 0.07, -0.13), V(-0.12, 0.07, 0.13)],
        [quadrilMundo(f, 0).add(V(1, 0, 0)), quadrilMundo(f, 1).add(V(1, 0, 0))], [qPe(0, 0.1), qPe(0, -0.1)]);
      f.coluna.updateMatrixWorld(true);
      const ph = lerp(2.35, 0.2, e);
      const maos = S.map((s, i) => {
        const cot = ombroMundo(f, i).add(V(0.05, 0.26, -s * 0.07));
        return cot.add(V(-Math.sin(ph) * 0.25, Math.cos(ph) * 0.25, -s * 0.02));
      });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(0.6, 0.6, s * 0.1))));
      const meio = maos[0].clone().add(maos[1]).multiplyScalar(0.5);
      const no = meio.clone().lerp(P.polia, 0.1 / meio.distanceTo(P.polia));
      P.no.position.copy(no);
      maos.forEach((m, i) => P.cordas[i].ligar(no, m.clone().add(V(0, 0.02, 0))));
      P.fio.ligar(no, P.polia);
    },
  },
  // ── Leva 2 (dez/2026): glúteo, core e carregamento ──
  {
    id: 'step_up',
    cam: { pos: [1.15, 1.55, 4.2], alvo: [0.12, 1.0, 0] },
    build(c) {
      const cx = box(0.46, 0.4, 0.5, COR.estofado); cx.position.set(0.32, 0.2, 0); c.add(cx);
      const hs = S.map(() => { const h = halter(); c.add(h); return h; });
      return { hs };
    },
    pose(f, P, e) {
      const k = e * e * (3 - 2 * e);
      pose(f, V(lerp(0.0, 0.27, e), lerp(0.79, 1.25, k), 0), 0, lerp(-0.22, -0.04, e));
      // perna da frente (direita) apoiada na caixa; a de trás sai do chão e sobe com o joelho
      const tras = V(lerp(-0.14, 0.24, k), 0.07 + 0.78 * Math.pow(e, 1.6) + 0.06 * Math.sin(Math.PI * e), -0.11);
      pernasIK(f, [tras, V(0.33, 0.47, 0.11)],
        [quadrilMundo(f, 0).add(V(1, 0.2, -0.05)), quadrilMundo(f, 1).add(V(1, 0, 0.05))],
        [qPe(lerp(-0.6, 0, Math.min(1, e * 2.2)), 0.05), qPe(0, -0.05)]);
      const maos = S.map((s, i) => ombroMundo(f, i).add(V(0.01, -0.5, s * 0.06)));
      maos.forEach((m, i) => { P.hs[i].position.copy(m); P.hs[i].quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)); });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(-0.6, -0.2, s * 0.15))));
    },
  },
  {
    id: 'abducao_polia',
    cam: { pos: [3.75, 1.4, 0.55], alvo: [0, 0.88, -0.1] },
    build(c) {
      c.add(tubo(V(0, 0, -0.62), V(0, 2.1, -0.62), 0.06));
      const base = box(0.5, 0.04, 0.4, COR.escuro); base.position.set(0, 0.02, -0.62); c.add(base);
      const roda = cyl(0.045, 0.045, 0.04, COR.escuro, 16); roda.position.set(0, 0.14, -0.56); roda.rotation.z = Math.PI / 2; c.add(roda);
      const fio = cabo(); c.add(fio);
      const can = cyl(0.05, 0.05, 0.08, COR.acento, 18); c.add(can);
      return { fio, can, polia: V(0, 0.14, -0.56) };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.92, 0.05), 0, 0);
      f.raiz.rotation.x = -0.2; f.raiz.updateMatrixWorld(true);
      const h = S.map((s, i) => quadrilMundo(f, i));
      const a = lerp(0.04, 0.72, e);
      const torn = h[1].clone().add(V(0.02, -Math.cos(a) * 0.82, Math.sin(a) * 0.82));
      pernasIK(f, [V(0.0, 0.07, -0.08), torn], [h[0].clone().add(V(1, 0, 0)), h[1].clone().add(V(1, 0, 0))], [qPe(0, 0.05), qPe(0, -0.05 - a * 0.2)]);
      f.pernas[1].tornozelo.getWorldPosition(P.can.position); P.can.position.add(V(0, 0.04, 0));
      P.can.quaternion.setFromUnitVectors(V(0, 1, 0), torn.clone().sub(h[1]).normalize());
      P.fio.ligar(P.polia, P.can.position);
      bracosIK(f, [V(0.06, 1.12, -0.56), h[1].clone().add(V(0.02, 0.1, 0.1))],
        [ombroMundo(f, 0).add(V(-0.3, -0.5, 0.1)), ombroMundo(f, 1).add(V(-0.3, -0.2, 0.8))]);
    },
  },
  {
    id: 'kickback_polia',
    cam: { pos: [0.3, 1.35, 3.3], alvo: [0.08, 0.82, 0] },
    build(c) {
      c.add(tubo(V(0.66, 0, 0), V(0.66, 2.1, 0), 0.06));
      const base = box(0.4, 0.04, 0.5, COR.escuro); base.position.set(0.66, 0.02, 0); c.add(base);
      const roda = cyl(0.045, 0.045, 0.04, COR.escuro, 16); roda.rotation.x = Math.PI / 2; roda.position.set(0.6, 0.14, 0.1); c.add(roda);
      const fio = cabo(); c.add(fio);
      const can = cyl(0.05, 0.05, 0.08, COR.acento, 18); c.add(can);
      return { fio, can, polia: V(0.6, 0.14, 0.1) };
    },
    pose(f, P, e) {
      pose(f, V(0, 0.9, 0), -0.5, -0.1);
      const h = S.map((s, i) => quadrilMundo(f, i));
      const th = lerp(0.62, -0.42, e); // ângulo da perna em relação ao corpo: à frente → para trás
      const dir = V(Math.sin(th - 0.5), -Math.cos(th - 0.5), 0);
      const torn = h[1].clone().addScaledVector(dir, 0.8).setZ(0.1);
      pernasIK(f, [V(0.02, 0.07, -0.1), torn],
        [h[0].clone().add(V(1, 0, 0)), h[1].clone().addScaledVector(dir, 0.4).add(V(Math.cos(th - 0.5), Math.sin(th - 0.5), 0))],
        [qPe(0, 0.05), qPe(th - 0.5 - 0.35, 0)]);
      f.pernas[1].tornozelo.getWorldPosition(P.can.position); P.can.position.addScaledVector(dir, -0.04);
      P.can.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      P.fio.ligar(P.polia, P.can.position);
      bracosIK(f, S.map(s => V(0.6, 1.0, s * 0.12)), S.map((s, i) => ombroMundo(f, i).add(V(-0.1, -0.6, s * 0.5))));
    },
  },
  {
    id: 'dead_bug',
    cam: { pos: [1.0, 1.5, 3.6], alvo: [0.2, 0.3, 0] },
    build(c) { const t = box(1.8, 0.015, 0.6, COR.chao); t.position.set(0.05, 0.008, 0); c.add(t); return {}; },
    pose(f, P, e, t = 0) {
      pose(f, V(0.02, 0.12, 0), Math.PI / 2, 0);
      quatMundo(f.cabeca, Q().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 - 0.12)));
      // a cada repetição troca o lado: braço de um lado e perna do outro se estendem juntos
      const lado = Math.floor(t / CICLO) % 2; // 0: braço esq. + perna dir.
      const mesa = (i) => quadrilMundo(f, i).add(V(0.41, 0.42, 0));
      const longe = (i) => quadrilMundo(f, i).add(V(0.79, 0.16, 0));
      const pernaAtiva = lado === 0 ? 1 : 0, bracoAtivo = lado === 0 ? 0 : 1;
      pernasIK(f, S.map((s, i) => (i === pernaAtiva ? mesa(i).lerp(longe(i), e) : mesa(i))),
        S.map((s, i) => quadrilMundo(f, i).add(V(0.5, 1.2, 0))),
        S.map((s, i) => qPe(Math.PI / 2 - 0.3 + (i === pernaAtiva ? -0.5 * e : 0), 0)));
      const maos = S.map((s, i) => {
        const o = ombroMundo(f, i); const ph = i === bracoAtivo ? lerp(0, 1.4, e) : 0;
        return o.add(V(-Math.sin(ph) * 0.5, Math.cos(ph) * 0.5, -s * 0.02));
      });
      bracosIK(f, maos, S.map((s, i) => ombroMundo(f, i).add(V(0.3, 0.3, s * 0.8))));
    },
  },
  {
    id: 'carregamento',
    cam: { pos: [2.5, 1.45, 2.0], alvo: [0.02, 0.9, 0] },
    build(c) { const h = halter(); h.scale.setScalar(1.35); c.add(h); return { h }; },
    pose(f, P, e, t = 0) {
      // caminhada no lugar com um halter pesado só na mão direita; o tronco não pode inclinar
      const g = t * Math.PI * 1.7;
      pose(f, V(0, 0.9 + 0.012 * Math.cos(2 * g), 0), 0, 0.02);
      pernasIK(f, S.map((s, i) => {
        const ph = g + i * Math.PI;
        return V(0.14 * Math.sin(ph), 0.07 + Math.max(0, 0.09 * Math.cos(ph)), s * 0.11);
      }), S.map((s, i) => quadrilMundo(f, i).add(V(1, 0, 0))), S.map(() => qPe()));
      const om = S.map((s, i) => ombroMundo(f, i));
      const maos = [om[0].clone().add(V(0.1 * Math.sin(g + Math.PI), -0.48, -0.05)), om[1].clone().add(V(0.02, -0.5, 0.06))];
      P.h.position.copy(maos[1]); P.h.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
      bracosIK(f, maos, S.map((s, i) => om[i].clone().add(V(-0.6, -0.2, s * 0.2))));
    },
  },
  {
    id: 'pallof',
    cam: { pos: [3.45, 1.5, 1.25], alvo: [0.22, 0.86, -0.22], alt: -0.55 },
    build(c) { return colunaPallof(c, 1.12); },
    pose(f, P, e) { posePallof(f, P, e, false); },
  },
  {
    id: 'pallof_ajoelhado',
    cam: { pos: [3.2, 1.25, 1.2], alvo: [0.15, 0.6, -0.22], alt: -0.55 },
    build(c) {
      const t = box(0.9, 0.015, 0.7, COR.chao); t.position.set(-0.1, 0.008, 0); c.add(t);
      return colunaPallof(c, 0.8);
    },
    pose(f, P, e) { posePallof(f, P, e, true); },
  },
  {
    id: 'pallof_isometrico',
    cam: { pos: [3.45, 1.5, 1.25], alvo: [0.22, 0.86, -0.22], alt: -0.55 },
    build(c) { return colunaPallof(c, 1.12); },
    // isométrico: braços estendidos o tempo todo; só a respiração e um leve tremor de esforço
    pose(f, P, e, t = 0) { posePallof(f, P, 1, false, 0.004 * Math.sin(t * 9)); },
  },
  {
    id: 'pallof_elastico',
    cam: { pos: [3.45, 1.5, 1.25], alvo: [0.22, 0.86, -0.3], alt: -0.55 },
    build(c) {
      // poste (gaiola/rack) com o elástico amarrado na altura do peito
      const poste = box(0.07, 2.0, 0.07, COR.estrutura); poste.position.set(0.12, 1.0, -0.9); c.add(poste);
      const base = box(0.3, 0.04, 0.3, COR.escuro); base.position.set(0.12, 0.02, -0.9); c.add(base);
      const no = torneadoLaco([[0.045, -0.025], [0.06, -0.025], [0.06, 0.025], [0.045, 0.025], [0.045, -0.025]], COR.acento, 24);
      no.position.set(0.12, 1.12, -0.9); c.add(no);
      const pega = new THREE.Group(); c.add(pega);
      const fitas = [0, 1].map(() => { const k = cabo(COR.acento, 0.011); c.add(k); return k; });
      return { pega, fitas, polia: V(0.12, 1.12, -0.86), elastico: true };
    },
    pose(f, P, e) { posePallof(f, P, e, false); },
  },
];

// Cadeira extensora / flexora (mesma máquina)
function maquinaSentada(c, tipo) {
  const a = box(0.5, 0.09, 0.46, COR.estofado); a.position.set(0.12, 0.47, 0); c.add(a);
  const enc = box(0.09, 0.62, 0.42, COR.estofado); enc.position.set(-0.17, 0.84, 0); enc.rotation.z = 0.12; c.add(enc);
  c.add(tubo(V(0.1, 0, 0), V(0.1, 0.43, 0), 0.04));
  const base = box(0.9, 0.04, 0.5, COR.escuro); base.position.set(0.15, 0.02, 0); c.add(base);
  for (const s of S) { const ap = box(0.05, 0.05, 0.12, COR.escuro); ap.position.set(0.04, 0.5, s * 0.3); c.add(ap); }
  if (tipo === 'flexora') { const r = cyl(0.055, 0.055, 0.42, COR.estofado, 16); r.rotation.x = Math.PI / 2; r.position.set(0.34, 0.69, 0); c.add(r); }
  const eixo = cyl(0.04, 0.04, 0.08, COR.escuro, 16); eixo.rotation.x = Math.PI / 2; eixo.position.set(0.42, 0.52, 0.32); c.add(eixo);
  c.add(tubo(V(0.42, 0.0, 0.32), V(0.42, 0.52, 0.32), 0.03));
  const rolo = cyl(0.06, 0.06, 0.36, COR.acento, 18); rolo.rotation.x = Math.PI / 2; c.add(rolo);
  const alav = cabo(COR.acento, 0.022); c.add(alav);
  const lig = cabo(COR.acento, 0.02); c.add(lig);
  return { rolo, alav, lig, eixo: V(0.42, 0.52, 0.32), lado: tipo === 'flexora' ? -1 : 1 };
}
function poseSentadoCadeira(f, P, joelhoZ, lado) {
  pose(f, V(0, 0.6, 0), 0, 0.1);
  for (const p of f.pernas) {
    p.quadril.rotation.set(0, 0, Math.PI / 2 - 0.03);
    p.joelho.rotation.set(0, 0, joelhoZ);
    p.tornozelo.rotation.set(0, 0, -0.12);
  }
  f.raiz.updateMatrixWorld(true);
  const pts = f.pernas.map(p => local(p.joelho, lado * 0.075, -0.33, 0));
  const c = pts[0].clone().add(pts[1]).multiplyScalar(0.5);
  P.rolo.position.copy(c);
  const ponta = c.clone().setZ(0.32);
  P.alav.ligar(P.eixo, ponta); P.lig.ligar(c.clone().setZ(0.18), ponta);
  bracosIK(f, S.map(s => V(0.05, 0.54, s * 0.3)), S.map((s, i) => ombroMundo(f, i).add(V(-0.3, -0.5, s * 0.6))));
}

// Cadeira abdutora / adutora (mesma máquina; muda o lado da almofada)
function maquinaAbdutora(c) {
  const a = box(0.5, 0.09, 0.5, COR.estofado); a.position.set(0.1, 0.47, 0); c.add(a);
  const enc = box(0.09, 0.66, 0.44, COR.estofado); enc.position.set(-0.21, 0.84, 0); enc.rotation.z = 0.26; c.add(enc);
  c.add(tubo(V(0.08, 0, 0), V(0.08, 0.43, 0), 0.04));
  const base = box(1.0, 0.04, 0.6, COR.escuro); base.position.set(0.18, 0.02, 0); c.add(base);
  for (const s of S) { const ap = box(0.05, 0.05, 0.12, COR.escuro); ap.position.set(0.06, 0.5, s * 0.32); c.add(ap); }
  const pads = S.map(() => { const p = box(0.24, 0.14, 0.045, COR.acento); c.add(p); return p; });
  const alavs = S.map(() => { const l = cabo(COR.acento, 0.02); c.add(l); return l; });
  const apoios = S.map(() => { const p = box(0.08, 0.03, 0.14, COR.escuro); c.add(p); return p; });
  return { pads, alavs, apoios };
}
/** a = abertura de cada coxa (rad); lado +1 almofada por fora (abdutora), −1 por dentro (adutora) */
function poseAbdutora(f, P, a, lado) {
  pose(f, V(-0.01, 0.6, 0), 0.22, -0.16);
  const h = S.map((s, i) => quadrilMundo(f, i));
  const joelhos = S.map((s, i) => h[i].clone().add(V(Math.cos(a) * L.coxa * 0.99, 0.03, s * Math.sin(a) * L.coxa)));
  const torns = joelhos.map((k, i) => k.clone().add(V(0.1, -0.39, S[i] * 0.02)));
  pernasIK(f, torns, joelhos.map((k, i) => k.clone().multiplyScalar(2).sub(h[i].clone().add(torns[i]).multiplyScalar(0.5)).add(V(0, 0.2, 0))),
    S.map(s => qPe(0.08, -s * a * 0.7)));
  joelhos.forEach((k, i) => {
    const s = S[i];
    const n = V(-Math.sin(a) * s, 0, Math.cos(a)).multiplyScalar(s * lado); // normal da lateral da coxa
    const pad = k.clone().add(V(-0.06, 0, 0)).addScaledVector(n, 0.085);
    P.pads[i].position.copy(pad); P.pads[i].rotation.set(0, -s * a, 0);
    P.alavs[i].ligar(V(0.1, 0.42, s * 0.06), pad.clone().add(V(0, -0.07, 0)));
    P.apoios[i].position.copy(torns[i].clone().add(V(0.05, -0.08, 0)));
  });
  bracosIK(f, S.map(s => V(0.07, 0.53, s * 0.32)), S.map((s, i) => ombroMundo(f, i).add(V(-0.3, -0.5, s * 0.6))));
}

// Pallof press: coluna com polia na altura da pegada (em pé ou ajoelhada)
function colunaPallof(c, altura) {
  c.add(tubo(V(0.1, 0, -0.74), V(0.1, 2.1, -0.74), 0.06));
  const base = box(0.4, 0.04, 0.5, COR.escuro); base.position.set(0.1, 0.02, -0.74); c.add(base);
  const roda = cyl(0.045, 0.045, 0.04, COR.escuro, 16); roda.position.set(0.1, altura, -0.68); c.add(roda);
  const pega = new THREE.Group();
  const barra = cyl(0.017, 0.017, 0.15, COR.acento, 12); barra.rotation.x = Math.PI / 2; pega.add(barra);
  const argola = cyl(0.02, 0.02, 0.06, COR.acento, 10); argola.rotation.z = Math.PI / 2; argola.position.set(-0.03, 0, -0.08); pega.add(argola);
  c.add(pega);
  const fio = cabo(); c.add(fio);
  return { pega, fio, polia: V(0.1, altura, -0.66) };
}
/** De lado para a carga: só os braços se movem, o tronco resiste à rotação. */
function posePallof(f, P, e, ajoelhada, tremor = 0) {
  let base;
  if (ajoelhada) {
    pose(f, V(-0.02, 0.52, 0), 0, -0.02);
    const h = S.map((s, i) => quadrilMundo(f, i));
    pernasIK(f, S.map((s, i) => h[i].clone().setY(0).add(V(-0.38, 0.075, 0))), S.map((s, i) => h[i].clone().add(V(0.3, -1, 0))), S.map(() => qPe(Math.PI - 0.15, 0)));
    base = V(0, 0.78, 0);
  } else {
    pose(f, V(0, 0.9, 0), 0, -0.02);
    pernasIK(f, S.map(s => V(0.02, 0.07, s * 0.2)), S.map(s => quadrilMundo(f, (s + 1) / 2).add(V(1, 0, s * 0.3))), S.map(s => qPe(0, -s * 0.12)));
    base = V(0, 1.08, 0);
  }
  const m = V(lerp(0.17, 0.58, e) + tremor, base.y + 0.04 * e, lerp(-0.01, -0.03, e) + tremor);
  P.pega.position.copy(m);
  bracosIK(f, S.map(s => m.clone().add(V(-0.01, 0, s * 0.045))), S.map((s, i) => ombroMundo(f, i).add(V(-0.1, -0.6, s * 0.5))));
  if (P.elastico) {
    // elástico: duas fitas da amarração até as mãos, esticando conforme os braços estendem
    P.fitas.forEach((k, i) => k.ligar(P.polia.clone().add(V(0, (i - 0.5) * 0.03, 0)), m.clone().add(V(-0.01, (i - 0.5) * 0.03, -0.04))));
  } else {
    P.fio.ligar(P.polia, m.clone().add(V(-0.03, 0, -0.1)));
  }
}

// ── Renderizador e cena ────────────────────────────────────────────────
let AMBIENTE = null;
/** Configura o renderizador (tone mapping, sombras) e gera o ambiente de estúdio uma vez. */
export function prepararRenderer(r) {
  r.toneMapping = THREE.NoToneMapping; // mantém as cores da marca fiéis ao hex
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  const pm = new THREE.PMREMGenerator(r);
  AMBIENTE = pm.fromScene(new RoomEnvironment(r), 0.04).texture;
  pm.dispose();
  for (const m of mats.values()) m.envMapIntensity = 0.55;
  return AMBIENTE;
}

const POR_ID = Object.fromEntries(POSES.map(p => [p.id, p]));
POR_ID_BUILD.legpress = POR_ID.legpress.build;

/** Cena pronta de uma animação do catálogo (null se o id não existir). */
export function criarCena(id) {
  const ex = POR_ID[id]; const meta = CATALOGO.find(c => c.id === id);
  if (!ex || !meta) return null;
  const cena = new THREE.Scene();
  cena.environment = AMBIENTE;
  cena.add(new THREE.HemisphereLight(0xffffff, 0xe6d9dc, 0.45));
  const [ax, , az] = ex.cam.alvo;
  const sol = new THREE.DirectionalLight(0xfff6f2, 1.55);
  sol.position.set(ax + 0.35, 5, az + 0.6); sol.target.position.set(ax, 0.4, az);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  Object.assign(sol.shadow.camera, { left: -1.7, right: 1.7, top: 1.9, bottom: -1.3, near: 0.5, far: 9 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02; sol.shadow.radius = 4;
  cena.add(sol, sol.target);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.13, color: 0x3c2a30 }));
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; cena.add(chao);
  for (const m of mats.values()) m.envMapIntensity = 0.55;
  const fig = makeFigure(); cena.add(fig.raiz);
  const props = ex.build(cena, fig);
  const sb = sombra(0.75); sb.position.x = ax; sb.material.opacity = 0.7; cena.add(sb);
  return {
    cena, fig, props, sol,
    posar(t, eFixo) {
      const r = repeticao(t, ritmoDe(meta)); const e = eFixo ?? (meta.estatico ? 0 : r.e);
      ex.pose(fig, props, e, t);
      return r;
    },
    descartar() {
      cena.traverse(o => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        if (o.material.map) o.material.map.dispose();
        if (o.material.userData?.proprio) o.material.dispose(); // materiais clonados para o destaque
      });
    },
  };
}

// ── Camadas de movimento (motion-skills) ───────────────────────────────
// Por cima da pose principal: músculo em destaque, respiração e rabo de cavalo
// com atraso. Tudo é função de t (determinístico), como a própria pose.
const MUSCULOS = {
  agachamento: ['coxa', 'gluteo'], legpress: ['coxa', 'gluteo'], extensora: ['coxa'], flexora: ['coxa'],
  supino: ['tronco', 'braco'], remada: ['tronco', 'braco'], puxada: ['tronco', 'braco'],
  desenvolvimento: ['ombro', 'braco'], rosca: ['braco'], triceps: ['braco'], lateral: ['ombro'],
  voador: ['tronco', 'ombro'], stiff: ['coxa', 'gluteo'], pelvica: ['gluteo', 'coxa'],
  afundo: ['coxa', 'gluteo'], panturrilha: ['panturrilha'], abdominal: ['tronco'], prancha: ['tronco'],
  crucifixo_inverso: ['ombro', 'tronco'], elevacao_frontal: ['ombro'], abdutora: ['gluteo', 'coxa'], adutora: ['coxa'],
  remada_curvada: ['tronco', 'braco'], remada_alta: ['ombro', 'braco'], supino_inclinado: ['tronco', 'ombro'],
  mesa_flexora: ['coxa'], triceps_testa: ['braco'], abdominal_infra: ['tronco'], gluteo_coice: ['gluteo'],
  panturrilha_leg: ['panturrilha'], triceps_frances: ['braco'],
  step_up: ['coxa', 'gluteo'], abducao_polia: ['gluteo'], kickback_polia: ['gluteo'], dead_bug: ['tronco'], carregamento: ['tronco'], pallof: ['tronco'], pallof_ajoelhado: ['tronco'], pallof_isometrico: ['tronco'], pallof_elastico: ['tronco'],
};
const ESFORCO = new Set(['Subida', 'Puxada', 'Extensão', 'Flexão', 'Fechando', 'Abrindo', 'Estende']);

function prepararCamadas(sc, meta) {
  const alvos = MUSCULOS[meta.id] ?? [];
  const brilho = [];
  // Halo (fresnel): casca inflada pela normal que brilha nas bordas — legível sobre pele e tecido escuro
  const halo = new THREE.ShaderMaterial({
    uniforms: { cor: { value: new THREE.Color(0xff6fa0) }, forca: { value: 0 } },
    vertexShader: `
      uniform float forca; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 p = position + normal * (0.006 + 0.01 * forca);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 cor; uniform float forca; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        gl_FragColor = vec4(cor, (0.18 + 0.82 * f) * forca);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  halo.userData.proprio = true;
  const cascas = [];
  sc.fig.raiz.traverse(o => {
    if (o.isMesh && alvos.includes(o.userData.musculo)) {
      o.material = o.material.clone(); o.material.userData.proprio = true;
      o.material.emissive = new THREE.Color(0xe8799f); o.material.emissiveIntensity = 0;
      // tecido escuro pede menos brilho para não virar magenta
      o.material.userData.ganho = o.userData.musculo === 'gluteo' ? 0.35 : o.userData.musculo === 'tronco' ? 0.6 : 0.62;
      brilho.push(o.material); cascas.push(o);
    }
  });
  for (const o of cascas) { const c = new THREE.Mesh(o.geometry, halo); c.renderOrder = 2; c.castShadow = false; c.receiveShadow = false; o.add(c); }

  const iEsf = meta.estatico ? 0 : meta.fases.findIndex(f => ESFORCO.has(f));
  const R = ritmoDe(meta);
  const { raboPivo, tronco, cabeca } = sc.fig;
  const qCab = new THREE.Quaternion(), baixo = new THREE.Vector3(), d0 = new THREE.Vector3(-0.523, -0.852, 0);
  const qGrav = new THREE.Quaternion(), qBal = new THREE.Quaternion(), eixoZ = new THREE.Vector3(0, 0, 1), alvo = new THREE.Vector3();

  return {
    iEsforco: iEsf,
    aplicar(t) {
      const r = repeticao(t, R);
      const esforco = meta.estatico ? 1 : (r.fase === iEsf ? Math.sin(Math.PI * r.prog) : 0);
      // Músculo: sempre marcado de leve, mais forte no esforço, com pulso suave
      const pulso = 0.5 + 0.5 * Math.sin(t * 6.0);
      const k = meta.estatico ? 0.7 + 0.15 * Math.sin(t * 1.6) : 0.3 + 0.7 * Math.pow(esforco, 0.7);
      for (const m of brilho) m.emissiveIntensity = k * 0.55 * m.userData.ganho;
      halo.uniforms.forca.value = k * (0.85 + 0.15 * pulso * (meta.estatico ? 1 : esforco));
      // Respiração: expira no esforço (tronco recolhe), inspira na volta
      const b = meta.estatico ? Math.sin(t * 1.6) : r.fase === -1 ? 0 : (r.fase === iEsf ? -1 : 0.7) * Math.sin(Math.PI * r.prog);
      tronco.scale.set(0.78 * (1 + 0.03 * b), 1 + 0.008 * b, 1.42 * (1 + 0.022 * b));
      // Rabo de cavalo: pende pela gravidade e balança atrasado em relação ao corpo
      sc.fig.raiz.updateMatrixWorld(true);
      cabeca.getWorldQuaternion(qCab);
      baixo.set(0, -1, 0).applyQuaternion(qCab.invert());
      alvo.copy(d0).lerp(baixo, 0.75).normalize();
      qGrav.setFromUnitVectors(d0, alvo);
      const e0 = r.e, e1 = repeticao(t - 0.16, R).e, e2 = repeticao(t - 0.34, R).e;
      qBal.setFromAxisAngle(eixoZ, (e0 - e1) * 1.6 - (e1 - e2) * 0.7 + 0.04 * Math.sin(t * 2.3));
      raboPivo.quaternion.copy(qGrav).multiply(qBal);
      return { esforco, respira: r.fase === -1 ? null : r.fase === iEsf ? 'expire' : 'inspire' };
    },
  };
}

// ── Player (um por exercício aberto) ───────────────────────────────────
const EIXO_Y = new THREE.Vector3(0, 1, 0);
/** Azimutes (lado e "outro ângulo") ao redor do alvo, para mover a câmera em arco. */
function geometriaCamera(id) {
  const c = POR_ID[id].cam;
  const alvo = new THREE.Vector3(...c.alvo), pos = new THREE.Vector3(...c.pos);
  const d = pos.clone().sub(alvo);
  const az0 = Math.atan2(d.z, d.x), raio = Math.hypot(d.x, d.z);
  // Outro ângulo: de lado → quase de frente; de frente → de lado; 3/4 → de frente (anilhas não tampam)
  const az1 = c.alt ?? (Math.abs(az0) < 0.4 ? 1.3 : Math.abs(az0) > 0.8 ? 0.3 : 0.08);
  return { alvo, y: pos.y, raio, az0, az1 };
}
export function posicionarCamera(cam, id, girado) {
  const g = geometriaCamera(id); const az = girado ? g.az1 : g.az0;
  cam.position.set(g.alvo.x + Math.cos(az) * g.raio, g.y, g.alvo.z + Math.sin(az) * g.raio); cam.lookAt(g.alvo);
}

export interface QuadroAnimacao {
  e: number; fase: number; prog: number
  /** 0..1 — intensidade do esforço agora (para a interface pulsar junto) */
  esforco: number
  /** dica de fôlego da fase atual (null nas pausas) */
  respira: 'expire' | 'inspire' | null
  /** repetições completas (ou segundos, nos isométricos) */
  contagem: number
}

/**
 * Liga a animação `id` a um <canvas>. Só desenha quando o canvas está visível na tela.
 * Pausar, câmera lenta e troca de ângulo acontecem com transição suave (slow in / slow out).
 */
export function criarPlayer(canvas: HTMLCanvasElement, id: string, opcoes: {
  aoQuadro?: (q: QuadroAnimacao) => void; tocando?: boolean; cameraViva?: boolean
} = {}) {
  const { aoQuadro, cameraViva = true } = opcoes;
  if (!POR_ID[id]) return null;
  const meta = CATALOGO.find(c => c.id === id);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const amb = prepararRenderer(r);
  r.setClearColor(COR.fundo, 1);
  const sc = criarCena(id);
  const camadas = prepararCamadas(sc, meta);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  const g = geometriaCamera(id);
  let tocando = opcoes.tocando ?? true;
  let t = 0, vel = tocando ? 1 : 0, velAlvo = 1, girado = false, mix = 0, relogio = 0;
  let visivel = true, raf = 0, antes = performance.now();

  function tamanho() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  function desenhar() {
    const rep = sc.posar(t);
    const extra = camadas.aplicar(t);
    // Câmera: arco entre os dois ângulos + balanço ambiente lento e sutil
    let az = g.az0 + (g.az1 - g.az0) * mix, y = g.y;
    if (cameraViva) { az += 0.07 * Math.sin(relogio * 0.37); y += 0.04 * Math.sin(relogio * 0.29 + 1); }
    cam.position.set(g.alvo.x + Math.cos(az) * g.raio, y, g.alvo.z + Math.sin(az) * g.raio); cam.lookAt(g.alvo);
    r.render(sc.cena, cam);
    aoQuadro?.({ ...rep, ...extra, contagem: meta.estatico ? Math.floor(t) : Math.floor(t / CICLO) });
  }
  const ro = new ResizeObserver(() => { tamanho(); desenhar(); }); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }); io.observe(canvas);
  tamanho(); desenhar();

  function quadro(agora) {
    raf = requestAnimationFrame(quadro);
    const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
    if (!visivel) return;
    // Transições amortecidas (independentes da taxa de quadros)
    vel += ((tocando ? velAlvo : 0) - vel) * (1 - Math.exp(-6 * dt));
    mix += ((girado ? 1 : 0) - mix) * (1 - Math.exp(-3.5 * dt));
    const parado = !tocando && vel < 0.002 && Math.abs((girado ? 1 : 0) - mix) < 0.002;
    if (parado) return; // pausado e câmera assentada: não gasta bateria
    if (cameraViva) relogio += dt;
    t += dt * vel; desenhar();
  }
  raf = requestAnimationFrame(quadro);

  return {
    tocar(v) { tocando = v; },
    velocidade(v) { velAlvo = v; },
    girar(v) { girado = v; },
    destruir() {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      sc.descartar(); amb?.dispose(); r.dispose(); r.forceContextLoss();
    },
  };
}

// ── Miniaturas (imagem estática do meio da repetição) ──────────────────
let rMini = null;
/** PNG (data URL) da animação no meio do movimento, para listas. */
export function miniatura(id: string, px = 144): string | null {
  if (!POR_ID[id]) return null;
  if (!rMini) {
    rMini = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, preserveDrawingBuffer: true });
    rMini.setPixelRatio(1); prepararRenderer(rMini); rMini.setClearColor(COR.fundo, 1);
  }
  rMini.setSize(px, px, false);
  const sc = criarCena(id);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
  posicionarCamera(cam, id, false);
  sc.posar(0, 0.55);
  rMini.render(sc.cena, cam);
  const url = rMini.domElement.toDataURL('image/png');
  sc.descartar();
  return url;
}
