// Motor de cálculo trabalhista: tabelas do ano em TABELAS (fontes oficiais em TABELAS.fontes).
// IRRF: Lei 15.270/2025 + tabela progressiva mensal vigente desde 05/2025.
// Ao virar o ano, troque só o objeto TABELAS (valores, seguro, salário-família e fontes) e rode `npm test`.
// Site, API e planilhas leem daqui.

export const TABELAS = {
  ano: 2026,
  salarioMinimo: 1621.0,
  inss: [
    { ate: 1621.0, aliquota: 0.075 },
    { ate: 2902.84, aliquota: 0.09 },
    { ate: 4354.27, aliquota: 0.12 },
    { ate: 8475.55, aliquota: 0.14 },
  ],
  irrf: [
    { ate: 2428.8, aliquota: 0, deduzir: 0 },
    { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 },
    { ate: 3751.05, aliquota: 0.15, deduzir: 394.16 },
    { ate: 4664.68, aliquota: 0.225, deduzir: 675.49 },
    { ate: Infinity, aliquota: 0.275, deduzir: 908.73 },
  ],
  deducaoDependente: 189.59,
  descontoSimplificado: 607.2,
  // Redutor da Lei 15.270/2025, calculado sobre o rendimento tributável bruto
  redutor: { isencaoAte: 5000, maximo: 312.89, faixaAte: 7350, a: 978.62, b: 0.133145 },
  // Seguro-desemprego (o mínimo da parcela é o salário mínimo acima) e salário-família.
  seguro: { teto: 2518.65, f1: 2222.17, f2: 3703.99, base2: 1777.74 },
  salarioFamilia: { cota: 67.54, limite: 1980.38 },
  // Atos oficiais de onde saíram os valores: as citações do site e das planilhas vêm daqui.
  fontes: {
    salarioMinimo: { ato: 'Decreto 12.797', ano: 2025, data: '23/12/2025' },
    inss: { ato: 'Portaria Interministerial MPS/MF nº 13', ano: 2026, data: '09/01/2026', dou: '12/01/2026' }, // faixas, teto e salário-família
    seguro: { orgao: 'MTE', vigencia: '11/01/2026' },
  },
};

const r2 = (v) => Math.round(Math.round(v * 1e6) / 1e4) / 100;

export function inss(salario, t = TABELAS) {
  let total = 0;
  let piso = 0;
  for (const f of t.inss) {
    if (salario <= piso) break;
    total += (Math.min(salario, f.ate) - piso) * f.aliquota;
    piso = f.ate;
  }
  return r2(total);
}

function impostoTabela(base, t) {
  if (base <= 0) return 0;
  const f = t.irrf.find((x) => base <= x.ate);
  return Math.max(0, base * f.aliquota - f.deduzir);
}

export function redutorIR(rendimentoBruto, imposto, t = TABELAS) {
  const { isencaoAte, maximo, faixaAte, a, b } = t.redutor;
  if (rendimentoBruto <= isencaoAte) return Math.min(imposto, maximo);
  if (rendimentoBruto <= faixaAte) return Math.min(imposto, Math.max(0, a - b * rendimentoBruto));
  return 0;
}

/**
 * IRRF mensal.
 * @param bruto rendimento tributável bruto
 * @param deducoesLegais INSS + dependentes + pensão
 * @param permiteSimplificado usa o desconto simplificado quando for melhor
 */
export function irrf(bruto, deducoesLegais, { permiteSimplificado = true, t = TABELAS } = {}) {
  const deducao = permiteSimplificado ? Math.max(deducoesLegais, t.descontoSimplificado) : deducoesLegais;
  const base = Math.max(0, bruto - deducao);
  const tabela = impostoTabela(base, t);
  const reducao = redutorIR(bruto, tabela, t);
  return {
    base: r2(base),
    usouSimplificado: permiteSimplificado && t.descontoSimplificado > deducoesLegais,
    impostoTabela: r2(tabela),
    reducao: r2(reducao),
    imposto: r2(Math.max(0, tabela - reducao)),
  };
}

export function salarioLiquido({ salario, dependentes = 0, pensao = 0, outrosDescontos = 0, t = TABELAS }) {
  const vInss = inss(salario, t);
  const ir = irrf(salario, vInss + dependentes * t.deducaoDependente + pensao, { t });
  const liquido = salario - vInss - ir.imposto - pensao - outrosDescontos;
  return { bruto: r2(salario), inss: vInss, ir, pensao: r2(pensao), outrosDescontos: r2(outrosDescontos), liquido: r2(liquido) };
}

// Aumento salarial: quanto do aumento chega ao líquido (INSS e IRRF antes e depois). Aceita valor ou percentual.
// Na faixa do redutor da Lei 15.270 (R$ 5.000 a R$ 7.350) a redução encolhe enquanto a tabela sobe, e sobra perto de metade.
export function aumentoSalarial({ salario, aumento = 0, aumentoPct = 0, dependentes = 0, t = TABELAS }) {
  if (!(salario > 0)) return { erro: 'Informe o salário bruto atual.' };
  const valor = r2(aumento > 0 ? aumento : (salario * Math.max(0, aumentoPct)) / 100);
  if (!(valor > 0)) return { erro: 'Informe o aumento em reais ou em porcentagem.' };
  const antes = salarioLiquido({ salario, dependentes, t });
  const depois = salarioLiquido({ salario: r2(salario + valor), dependentes, t });
  const fica = r2(depois.liquido - antes.liquido);
  const red = t.redutor;
  return {
    aumento: valor, antes, depois,
    inss: r2(depois.inss - antes.inss),
    ir: r2(depois.ir.imposto - antes.ir.imposto),
    fica,
    ficaPct: r2((fica / valor) * 100),
    faixaRedutor: salario < red.faixaAte && salario + valor > red.isencaoAte,
  };
}

// 13º: tributação exclusiva na fonte, sem desconto simplificado; redutor aplicável.
export function decimoTerceiro({ salario, meses = 12, mediaVariaveis = 0, dependentes = 0, t = TABELAS }) {
  const m = Math.min(12, Math.max(0, Math.floor(meses)));
  const bruto = r2(((salario + mediaVariaveis) * m) / 12);
  const primeiraParcela = r2(bruto / 2);
  const vInss = inss(bruto, t);
  const ir = irrf(bruto, vInss + dependentes * t.deducaoDependente, { permiteSimplificado: false, t });
  const segundaParcela = r2(bruto - primeiraParcela - vInss - ir.imposto);
  return { bruto, meses: m, primeiraParcela, inss: vInss, ir, segundaParcela, liquidoTotal: r2(primeiraParcela + segundaParcela) };
}

// Férias: dias gozados + 1/3; abono pecuniário (venda de até 10 dias) é isento de INSS e IR.
export function ferias({ salario, dias = 30, diasVendidos = 0, mediaVariaveis = 0, dependentes = 0, t = TABELAS }) {
  const base = salario + mediaVariaveis;
  const vendidos = Math.min(10, Math.max(0, diasVendidos));
  const gozados = Math.min(30, Math.max(0, dias)) - vendidos;
  const valorFerias = r2((base / 30) * gozados);
  const terco = r2(valorFerias / 3);
  const abono = r2((base / 30) * vendidos);
  const tercoAbono = r2(abono / 3);
  const tributavel = valorFerias + terco;
  const vInss = inss(tributavel, t);
  const ir = irrf(tributavel, vInss + dependentes * t.deducaoDependente, { t });
  const bruto = r2(tributavel + abono + tercoAbono);
  return { gozados, valorFerias, terco, abono, tercoAbono, bruto, inss: vInss, ir, liquido: r2(bruto - vInss - ir.imposto) };
}

// Divisor do salário-hora pela data do trabalho: EC 141/2026 (42 h por semana desde 16/12/2026 e 40 h desde 16/12/2027),
// Decreto 13.173/2026, art. 5º (210 e 200) e Portaria MTE 2.041/2026, art. 10. Divisor menor já previsto em contrato ou
// norma coletiva prevalece: por isso jornadaMensal continua editável.
export const DIVISORES = [{ desde: '2027-12-16', divisor: 200, semana: 40 }, { desde: '2026-12-16', divisor: 210, semana: 42 }, { desde: '1988-10-05', divisor: 220, semana: 44 }];
export const divisorEm = (dataISO) => DIVISORES.find((d) => dataISO >= d.desde)?.divisor ?? 220;

// Horas extras com reflexo no DSR. Sem diasUteis/domingosFeriados: 1/6 do valor das horas extras (Portaria MTE
// 2.041/2026, art. 11, § 7º, desde 16/12/2026). Com os dois informados: regra anterior, por dias (Súmula 172 do TST).
export function horaExtra({ salario, jornadaMensal = 210, horas50 = 0, horas100 = 0, diasUteis, domingosFeriados }) {
  const valorHora = salario / jornadaMensal;
  const v50 = r2(valorHora * 1.5 * horas50);
  const v100 = r2(valorHora * 2 * horas100);
  const totalHE = v50 + v100;
  const dsr = diasUteis > 0 && domingosFeriados !== undefined ? r2((totalHE / diasUteis) * domingosFeriados) : r2(totalHE / 6);
  return { valorHora: r2(valorHora), v50, v100, dsr, total: r2(totalHE + dsr) };
}

// ---------- Datas (UTC, formato AAAA-MM-DD) ----------
const D = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDias = (dt, n) => new Date(dt.getTime() + n * 86400000);
const addMeses = (dt, n) => {
  const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + n, d = dt.getUTCDate();
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, ultimo)));
};
const diasEntre = (a, b) => Math.round((b - a) / 86400000);

export function anosCompletos(inicio, fim) {
  let n = 0;
  while (addMeses(inicio, 12 * (n + 1)) <= fim) n++;
  return n;
}

// Avos por período aquisitivo: meses cheios + fração ≥ 15 dias (fim inclusivo)
export function avosPeriodo(inicio, fim) {
  const limite = addDias(fim, 1);
  if (limite <= inicio) return 0;
  let m = 0;
  while (addMeses(inicio, m + 1) <= limite) m++;
  return m + (diasEntre(addMeses(inicio, m), limite) >= 15 ? 1 : 0);
}

// Avos de 13º: meses do calendário com 15 dias ou mais trabalhados
export function avosCalendario(inicio, fim) {
  let n = 0;
  let cur = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), 1));
  while (cur <= fim) {
    const prox = addMeses(cur, 1);
    const a = inicio > cur ? inicio : cur;
    const b = fim < addDias(prox, -1) ? fim : addDias(prox, -1);
    if (diasEntre(a, b) + 1 >= 15) n++;
    cur = prox;
  }
  return n;
}

export function diasAvisoPrevio(anos) {
  return Math.min(90, 30 + 3 * anos); // Lei 12.506/2011
}

// ---------- Rescisão ----------
export const TIPOS_RESCISAO = {
  semJusta: { nome: 'Demissão sem justa causa', multa: 0.4, saque: 1, seguro: true, prop: true, avisoEmpresa: 1 },
  pedido: { nome: 'Pedido de demissão', multa: 0, saque: 0, seguro: false, prop: true, avisoEmpresa: 0 },
  acordo: { nome: 'Acordo (art. 484-A)', multa: 0.2, saque: 0.8, seguro: false, prop: true, avisoEmpresa: 0.5 },
  justaCausa: { nome: 'Demissão por justa causa', multa: 0, saque: 0, seguro: false, prop: false, avisoEmpresa: 0 },
};

/**
 * @param aviso 'indenizado' | 'trabalhado' | 'naoCumprido' (pedido sem cumprir) | 'dispensado'
 */
export function rescisao({ salario, admissao, saida, tipo = 'semJusta', aviso = 'indenizado', feriasVencidas = 0, saldoFGTS = 0, dependentes = 0, adiantamento13 = 0, t = TABELAS }) {
  const T = TIPOS_RESCISAO[tipo];
  const ini = D(admissao), fim = D(saida);
  const anos = anosCompletos(ini, fim);
  const diaria = salario / 30;
  const itens = [];
  const add = (rotulo, valor, extra = {}) => { if (valor > 0) itens.push({ rotulo, valor: r2(valor), ...extra }); };

  // Saldo de salário: dias trabalhados no mês da saída
  const inicioMes = new Date(Date.UTC(fim.getUTCFullYear(), fim.getUTCMonth(), 1));
  const diasSaldo = Math.min(30, diasEntre(ini > inicioMes ? ini : inicioMes, fim) + 1);
  const saldo = r2(diaria * diasSaldo);
  add(`Saldo de salário (${diasSaldo} dias)`, saldo, { tributavel: true });

  // Aviso prévio indenizado pago pela empresa (projeta o contrato)
  let diasAviso = 0, valorAviso = 0, projecao = fim;
  if (T.avisoEmpresa > 0 && aviso === 'indenizado') {
    // No acordo (art. 484-A, I, "a"), o aviso indenizado é pago pela metade: 39 dias viram 19,5 dias de valor.
    diasAviso = diasAvisoPrevio(anos) * T.avisoEmpresa;
    valorAviso = r2(diaria * diasAviso);
    projecao = addDias(fim, Math.ceil(diasAviso));
    add(`Aviso prévio indenizado (${String(diasAviso).replace('.', ',')} dias)`, valorAviso, { isento: true });
  }

  // 13º proporcional (anos anteriores considerados quitados)
  let decimo = 0, avos13 = 0;
  if (T.prop) {
    // Cada ano tem no máximo 12/12. Se a projeção do aviso passa de 31/12, os avos do ano seguinte saem em linha própria.
    const ano = fim.getUTCFullYear();
    const jan = new Date(Date.UTC(ano, 0, 1)), dez31 = new Date(Date.UTC(ano, 11, 31));
    const avosAno = avosCalendario(ini > jan ? ini : jan, projecao < dez31 ? projecao : dez31);
    const avosSeg = projecao > dez31 ? avosCalendario(new Date(Date.UTC(ano + 1, 0, 1)), projecao) : 0;
    avos13 = avosAno + avosSeg;
    const d1 = r2((salario * avosAno) / 12), d2 = r2((salario * avosSeg) / 12);
    decimo = r2(d1 + d2);
    add(avosSeg ? `13º proporcional de ${ano} (${avosAno}/12)` : `13º proporcional (${avosAno}/12)`, d1, { tributavel13: true });
    add(`13º de ${ano + 1} pela projeção do aviso (${avosSeg}/12)`, d2, { tributavel13: true });
  }

  // Férias vencidas (informadas) + férias proporcionais do período aquisitivo atual
  const venc = r2(salario * feriasVencidas);
  add(`Férias vencidas (${feriasVencidas} período${feriasVencidas > 1 ? 's' : ''})`, venc, { isento: true });
  add('1/3 sobre férias vencidas', venc / 3, { isento: true });
  let avosFerias = 0, propFerias = 0;
  if (T.prop) {
    avosFerias = avosPeriodo(addMeses(ini, 12 * anos), projecao);
    propFerias = r2((salario * avosFerias) / 12);
    add(`Férias proporcionais (${avosFerias}/12)`, propFerias, { isento: true });
    add('1/3 sobre férias proporcionais', propFerias / 3, { isento: true });
  }

  // Descontos
  const descontos = [];
  const desc = (rotulo, valor) => { if (valor > 0) descontos.push({ rotulo, valor: r2(valor) }); };
  const inssSaldo = inss(saldo, t);
  desc('INSS sobre saldo de salário', inssSaldo);
  const irSaldo = irrf(saldo, inssSaldo + dependentes * t.deducaoDependente, { t });
  desc('IRRF sobre saldo de salário', irSaldo.imposto);
  const inss13 = inss(decimo, t);
  desc('INSS sobre 13º', inss13);
  const ir13 = irrf(decimo, inss13 + dependentes * t.deducaoDependente, { permiteSimplificado: false, t });
  desc('IRRF sobre 13º', ir13.imposto);
  // 1ª parcela do 13º já paga (até 30/11) é abatida na rescisão
  desc('Adiantamento do 13º já pago (1ª parcela)', Math.max(0, adiantamento13));
  if (tipo === 'pedido' && aviso === 'naoCumprido') desc('Aviso prévio não cumprido (art. 487, §2º, CLT)', salario);

  const proventos = r2(itens.reduce((s, i) => s + i.valor, 0));
  const totalDescontos = r2(descontos.reduce((s, i) => s + i.valor, 0));

  // FGTS: depósito do mês da rescisão (8% sobre saldo, aviso e 13º) + multa
  const depositoRescisorio = r2(0.08 * (saldo + valorAviso + decimo));
  const baseMulta = saldoFGTS + depositoRescisorio;
  const multaFGTS = r2(baseMulta * T.multa);
  const saqueFGTS = r2(baseMulta * T.saque + multaFGTS);

  return {
    tipo: T.nome, anos, diasAviso, projecao: projecao.toISOString().slice(0, 10), avos13, avosFerias,
    itens, descontos, proventos, totalDescontos, liquido: r2(Math.max(0, proventos - totalDescontos)),
    fgts: { depositoRescisorio, multa: multaFGTS, saque: saqueFGTS, informouSaldo: saldoFGTS > 0 },
    seguroDesemprego: T.seguro,
  };
}

// ---------- Seguro-desemprego ----------
export const SEGURO = { minimo: TABELAS.salarioMinimo, ...TABELAS.seguro };

export function seguroDesemprego({ salarios, solicitacao = 1, mesesTrabalhados, s = SEGURO }) {
  const validos = salarios.filter((v) => v > 0);
  const media = validos.length ? validos.reduce((a, b) => a + b, 0) / validos.length : 0;
  let parcela;
  if (media <= s.f1) parcela = media * 0.8;
  else if (media <= s.f2) parcela = (media - s.f1) * 0.5 + s.base2;
  else parcela = s.teto;
  parcela = Math.min(s.teto, Math.max(s.minimo, parcela));
  // Lei 7.998/90, art. 4º: mínimo de meses e número de parcelas por solicitação
  const minimo = { 1: 12, 2: 9, 3: 6 }[Math.min(3, solicitacao)];
  let parcelas = 0;
  if (mesesTrabalhados >= minimo) {
    if (mesesTrabalhados >= 24) parcelas = 5;
    else if (mesesTrabalhados >= 12) parcelas = 4;
    else parcelas = 3;
  }
  return { media: r2(media), parcela: r2(parcela), parcelas, minimoMeses: minimo, total: r2(parcela * parcelas) };
}

// ---------- Adicionais ----------
export function adicionalNoturno({ salario, jornadaMensal = 210, horasNoturnas = 0, percentual = 20 }) {
  const valorHora = salario / jornadaMensal;
  const horasFictas = (horasNoturnas * 60) / 52.5; // hora noturna reduzida (art. 73, §1º, CLT)
  const adicional = r2(valorHora * (percentual / 100) * horasFictas);
  return { valorHora: r2(valorHora), horasFictas: r2(horasFictas), adicional, horasExtrasReducao: r2(horasFictas - horasNoturnas) };
}

export function insalubridade({ grau = 'medio', t = TABELAS }) {
  const pct = { minimo: 0.1, medio: 0.2, maximo: 0.4 }[grau];
  return { percentual: pct * 100, base: t.salarioMinimo, valor: r2(t.salarioMinimo * pct) };
}

export function periculosidade({ salario }) {
  return { valor: r2(salario * 0.3) };
}

// ---------- Custo do funcionário CLT para a empresa ----------
// Encargos mensais com provisões de 13º e férias + 1/3 (1/12 e 1/9 do salário por mês).
// INSS patronal (Lei 8.212/91, art. 22): 20% + RAT (1%, 2% ou 3%) + terceiros (Sistema S, salário-educação, INCRA).
// Simples Nacional: a CPP já está no DAS, exceto no Anexo IV (LC 123/2006, art. 18, §5º-C), que paga 20% + RAT, sem terceiros.
export const CUSTO_REGIMES = {
  simples: { nome: 'Simples Nacional (Anexos I, II, III e V)', patronal: false, terceiros: false },
  simplesIV: { nome: 'Simples Nacional, Anexo IV (construção, vigilância, limpeza, advocacia)', patronal: true, terceiros: false },
  normal: { nome: 'Lucro Presumido ou Real', patronal: true, terceiros: true },
};
export function custoFuncionario({ salario, regime = 'simples', rat = 2, terceiros = 5.8, valeTransporte = 0, beneficios = 0 }) {
  const R = CUSTO_REGIMES[regime];
  if (!R) throw new Error('regime inválido');
  const prov13 = r2(salario / 12);
  const provFerias = r2(salario / 12 + salario / 36); // 1/12 de férias + 1/3 sobre ela
  const base = salario + prov13 + provFerias; // base do FGTS e do INSS patronal
  const fgts = r2(0.08 * base);
  const inssPatronal = R.patronal ? r2(0.2 * base) : 0;
  const ratValor = R.patronal ? r2((rat / 100) * base) : 0;
  const terceirosValor = R.terceiros ? r2((terceiros / 100) * base) : 0;
  const vt = r2(Math.max(0, valeTransporte - 0.06 * salario)); // empresa paga o que passa de 6% do salário (Lei 7.418/85)
  const itens = [
    ['Salário', r2(salario)],
    ['13º (1/12 por mês)', prov13],
    ['Férias + 1/3 (provisão mensal)', provFerias],
    ['FGTS (8%)', fgts],
    ['INSS patronal (20%)', inssPatronal],
    [`RAT (${String(rat).replace('.', ',')}%)`, ratValor],
    [`Terceiros (${String(terceiros).replace('.', ',')}%)`, terceirosValor],
    ['Vale-transporte (parte da empresa)', vt],
    ['Outros benefícios', r2(beneficios)],
  ].filter(([, v]) => v > 0).map(([rotulo, valor]) => ({ rotulo, valor }));
  const mensal = r2(itens.reduce((t, i) => t + i.valor, 0));
  return {
    regime: R.nome, itens, mensal, anual: r2(mensal * 12),
    encargos: r2(mensal - salario), multiplicador: salario > 0 ? Math.round((mensal / salario) * 100) / 100 : 0,
    reservaMultaFGTS: r2(0.4 * fgts), // se demitir sem justa causa: 40% sobre o FGTS depositado (informativo)
  };
}

export const SALARIO_FAMILIA = TABELAS.salarioFamilia;
export function salarioFamilia({ remuneracao, filhos }) {
  const tem = remuneracao > 0 && remuneracao <= SALARIO_FAMILIA.limite;
  return { direito: tem, cota: SALARIO_FAMILIA.cota, total: tem ? r2(SALARIO_FAMILIA.cota * filhos) : 0 };
}

// ---------- Reforma tributária: preço com CBS/IBS em 2027 ----------
// 2027: PIS/Cofins extintos; CBS = alíquota de referência − 0,1 p.p.; IBS de teste 0,1%; ambos "por fora"; ICMS/ISS seguem iguais.
// Referência: 10,5%, fixada pelo Senado (Resolução 61/2026, DOU de 11/12/2026), abaixo dos 11,3%
// calculados pelo TCU (Acórdão 2933/2026). Em 2027: CBS = 10,5 − 0,1 = 10,4%; IBS = 0,1%.
export const CBS2027 = { referencia: 10.5, cbs: 10.4, ibs: 0.1, fonte: 'Resolução do Senado 61/2026 (DOU de 11/12/2026)' };
export const PIS_COFINS = { presumido: 3.65, real: 9.25 };

// Mantém a mesma margem de hoje (receita líquida − custo efetivo das compras) e calcula o preço com CBS/IBS por fora.
// preco: preço de venda hoje, sem ICMS/ISS e com PIS/Cofins embutidos; compras: custo das compras por unidade (valor pago hoje);
// reducaoCompras: % em que o fornecedor deve baixar o preço sem tributo (0 = não muda).
// pisCofins: % de PIS/Cofins que o produto paga hoje, quando não é o do regime (0 no produto com alíquota zero ou monofásico na revenda);
// a mesma alíquota vale para o crédito de hoje no Lucro Real (revenda de monofásico ou de alíquota zero não dá crédito).
export function precoCBS({ preco, regime = 'presumido', compras = 0, cbs = CBS2027.cbs, ibs = CBS2027.ibs, reducaoCompras = 0, pisCofins }) {
  if (!(preco > 0)) return { erro: 'Informe o preço de venda.' };
  if (!(regime in PIS_COFINS)) return { erro: 'Para o Simples Nacional, use o simulador do Simples (o DAS segue em 2027).' };
  if (compras < 0 || compras >= preco) return { erro: 'O custo das compras deve ser menor que o preço.' };
  if (pisCofins != null && !(pisCofins >= 0 && pisCofins <= 100)) return { erro: 'PIS/Cofins do produto: de 0% a 100%.' };
  const p = (pisCofins ?? PIS_COFINS[regime]) / 100, t = (cbs + ibs) / 100;
  const creditoHoje = regime === 'real' ? compras * p : 0;
  const tributoHoje = preco * p - creditoHoje;
  const custoHoje = compras - creditoHoje;
  const margem = preco * (1 - p) - custoHoje;
  const custo2027 = custoHoje * (1 - reducaoCompras / 100);
  const valorSemTributo = margem + custo2027;
  const tributoNota = valorSemTributo * t;
  const credito2027 = custo2027 * t;
  const precoFinal = valorSemTributo + tributoNota;
  return {
    regime, aliquota: r2((cbs + ibs)), margem: r2(margem),
    hoje: { preco: r2(preco), tributo: r2(tributoHoje), credito: r2(creditoHoje), custo: r2(custoHoje) },
    ano2027: { valorSemTributo: r2(valorSemTributo), cbsIbs: r2(tributoNota), credito: r2(credito2027), tributoLiquido: r2(tributoNota - credito2027), custo: r2(custo2027), precoFinal: r2(precoFinal) },
    variacao: r2(((precoFinal / preco) - 1) * 100),
  };
}

// ---------- Simples Nacional 2027: CBS/IBS dentro ou fora do DAS ----------
// Anexos da LC 123 (faixas 1–5 inalteradas em 2027; faixa 6 −0,1 p.p.). Partilha CBS/IBS 2027–2028: LC 214 art. 517
// (Anexos XVIII–XXII) e LC 227/2026 (Anexo III); Res. CGSN 140 art. 22-A (DAS remanescente de quem opta por fora).
const LIMITES_SN = [180000, 360000, 720000, 1800000, 3600000, 4800000];
export const SIMPLES = {
  I:   { nominal: [4, 7.3, 9.5, 10.7, 14.3, 18.9], deducao: [0, 5940, 13860, 22500, 87300, 378000], cbs: [15.33, 15.33, 15.33, 15.33, 15.33, 34.02], ibs: [0.17, 0.17, 0.17, 0.17, 0.17, 0] },
  II:  { nominal: [4.5, 7.8, 10, 11.2, 14.7, 29.9], deducao: [0, 5940, 13860, 22500, 85500, 720000], cbs: [13.85, 13.85, 13.85, 13.85, 13.85, 25.22], ibs: [0.15, 0.15, 0.15, 0.15, 0.15, 0] },
  III: { nominal: [6, 11.2, 13.5, 16, 21, 32.9], deducao: [0, 9360, 17640, 35640, 125640, 648000], cbs: [15.43, 16.91, 16.41, 16.41, 15.43, 19.29], ibs: [0.17, 0.19, 0.19, 0.19, 0.17, 0] },
  IV:  { nominal: [4.5, 9, 10.2, 14, 22, 32.9], deducao: [0, 8100, 12420, 39780, 183780, 828000], cbs: [21.26, 24.73, 23.74, 22.75, 21.76, 24.70], ibs: [0.24, 0.27, 0.26, 0.25, 0.24, 0] },
  V:   { nominal: [15.5, 18, 19.5, 20.5, 23, 30.4], deducao: [0, 4500, 9900, 17100, 62100, 540000], cbs: [16.96, 16.96, 17.95, 18.94, 16.96, 19.78], ibs: [0.19, 0.19, 0.20, 0.21, 0.19, 0] },
};

// Alíquota efetiva e fração da receita que corresponde a CBS e IBS dentro do DAS.
export function aliquotaSimples(anexo, rbt12) {
  const a = SIMPLES[anexo];
  if (!a) return { erro: 'Anexo inválido.' };
  if (!(rbt12 > 0) || rbt12 > 3600000) return { erro: 'Informe a receita dos últimos 12 meses (até R$ 3,6 milhões; acima disso o IBS já é pago fora do Simples).' };
  const f = LIMITES_SN.findIndex((l) => rbt12 <= l);
  const ae = f === 0 ? a.nominal[0] / 100 : (rbt12 * a.nominal[f] / 100 - a.deducao[f]) / rbt12;
  let fracCBS = ae * a.cbs[f] / 100, fracIBS = ae * a.ibs[f] / 100;
  if (f === 4 && anexo === 'III' && ae > 0.1492537) { fracCBS = (ae - 0.05) * 0.2320; fracIBS = (ae - 0.05) * 0.0026; }
  if (f === 4 && anexo === 'IV' && ae > 0.125) { fracCBS = (ae - 0.05) * 0.3627; fracIBS = (ae - 0.05) * 0.0040; }
  return { faixa: f + 1, aliquotaEfetiva: ae, fracCBS, fracIBS };
}

// Compara o resultado do mês nas duas opções, com o cliente pagando o mesmo nos dois cenários:
// - venda a empresas (que tomam crédito): mesmo custo efetivo para o cliente (receita × (1 − crédito que ele teria "por dentro"));
// - venda a consumidor final e a quem não toma crédito: mesmo preço final (a CBS/IBS sai de dentro do preço).
// compras: compras do mês de fornecedores fora do Simples, valor sem tributo (geram crédito só "por fora").
export function simplesDentroFora({ anexo = 'III', rbt12, receita, percentualEmpresas = 0, compras = 0, cbs = CBS2027.cbs, ibs = CBS2027.ibs }) {
  const al = aliquotaSimples(anexo, rbt12);
  if (al.erro) return al;
  if (!(receita > 0)) return { erro: 'Informe o faturamento do mês.' };
  const b = Math.min(Math.max(percentualEmpresas, 0), 100) / 100, t = (cbs + ibs) / 100;
  const { aliquotaEfetiva: ae, fracCBS, fracIBS } = al;
  const p = fracCBS + fracIBS; // fração da receita que vira crédito do cliente "por dentro"
  // Por dentro
  const das = receita * ae;
  const custoComprasDentro = compras * (1 + t);
  const resultadoDentro = receita - das - custoComprasDentro;
  // Por fora
  const vEmpresas = receita * b * (1 - p);
  const vConsumidor = receita * (1 - b) / (1 + t);
  const valorSemTributo = vEmpresas + vConsumidor;
  const dasRem = valorSemTributo * (ae - p);
  const debito = valorSemTributo * t, credito = compras * t;
  const resultadoFora = valorSemTributo - dasRem - compras;
  const diferenca = resultadoFora - resultadoDentro;
  return {
    faixa: al.faixa, aliquotaEfetiva: r2(ae * 100), creditoClienteDentro: r2(p * 100),
    dentro: { das: r2(das), creditoGerado: r2(receita * b * p), custoCompras: r2(custoComprasDentro), resultado: r2(resultadoDentro) },
    fora: { valorSemTributo: r2(valorSemTributo), dasRemanescente: r2(dasRem), cbsIbsNota: r2(debito), creditoCompras: r2(credito), cbsIbsRecolher: r2(Math.max(debito - credito, 0)), credor: r2(Math.max(credito - debito, 0)), resultado: r2(resultadoFora) },
    diferenca: r2(diferenca), melhor: Math.abs(diferenca) < 0.005 ? 'empate' : diferenca > 0 ? 'fora' : 'dentro',
  };
}

// ---------- Simples Nacional 2026: alíquota efetiva e valor do DAS ----------
// LC 123/2006, Anexos I a V na redação da LC 155/2016 (conferidos no Planalto em 10/12/2026). As faixas 1 a 5
// são as mesmas de SIMPLES; a 6ª faixa vigente até 2026 tem nominal 0,1 ponto acima da tabela de 2027 usada em SIMPLES.
// Alíquota efetiva: (RBT12 × nominal − PD) / RBT12 (art. 18, § 1º-A). Fator R: folha12 / RBT12 ≥ 28% leva as
// atividades do § 5º-I do Anexo V para o Anexo III (§§ 5º-J, 5º-M e 24). Início de atividade: Res. CGSN 140, art. 22
// (1º mês: receita do mês × 12; até o 12º mês: média dos meses anteriores × 12), regra válida até 2026.
const SN_FAIXA6_2026 = { I: 19, II: 30, III: 33, IV: 33, V: 30.5 };
export const SIMPLES_2026 = Object.fromEntries(Object.entries(SIMPLES).map(([k, a]) => [k, { nominal: [...a.nominal.slice(0, 5), SN_FAIXA6_2026[k]], deducao: [...a.deducao] }]));
export const SIMPLES_LIMITES = { faixas: LIMITES_SN, sublimite: 3600000, limite: 4800000, fatorR: 0.28 };
export const SIMPLES_ATIVIDADES = {
  I: 'Comércio (revenda de mercadorias)',
  II: 'Indústria (fabricação)',
  III: 'Serviços em geral, locação de bens móveis e atividades do Anexo V com Fator R de 28% ou mais',
  IV: 'Construção civil, vigilância, limpeza e conservação, advocacia',
  V: 'Serviços intelectuais e técnicos (engenharia, TI, publicidade, auditoria, medicina etc.) com Fator R abaixo de 28%',
};

// anexo: 'I'..'V'; rbt12: receita bruta dos 12 meses anteriores (ou, com mesesAtividade < 12, a soma dos meses
// anteriores de atividade); receitaMes: receita do mês de apuração; fatorR: true se a atividade é sujeita ao Fator R
// (o anexo passa a ser decidido pela folha: III ou V); folha12: folha dos 12 meses anteriores com encargos e pró-labore;
// mesesAtividade: meses de atividade antes do mês de apuração (0 = primeiro mês), só para empresas com menos de 12 meses.
export function dasSimples({ anexo, rbt12, receitaMes, fatorR = false, folha12, mesesAtividade } = {}) {
  anexo = String(anexo ?? '').trim().toUpperCase();
  if (!SIMPLES_2026[anexo]) return { erro: 'Anexo inválido: use I, II, III, IV ou V.' };
  if (!(receitaMes >= 0) || !Number.isFinite(receitaMes)) return { erro: 'Informe a receita do mês (zero ou mais).' };
  const avisos = [];
  const inicio = mesesAtividade !== undefined && mesesAtividade !== null && mesesAtividade !== '';
  let base = rbt12;
  if (inicio) {
    if (!Number.isInteger(mesesAtividade) || mesesAtividade < 0) return { erro: 'Meses de atividade antes do mês de apuração: número inteiro, 0 no primeiro mês.' };
    if (mesesAtividade >= 12) { /* regra geral */ } else if (mesesAtividade === 0) {
      if (!(receitaMes > 0)) return { erro: 'No primeiro mês de atividade, informe a receita do mês: o RBT12 proporcional é essa receita × 12.' };
      base = receitaMes * 12;
      avisos.push('Primeiro mês de atividade: RBT12 proporcional = receita do mês × 12 (Res. CGSN 140, art. 22).');
    } else {
      if (!(rbt12 >= 0)) return { erro: 'Informe a soma das receitas dos meses de atividade anteriores.' };
      base = (rbt12 / mesesAtividade) * 12;
      avisos.push(`Início de atividade: RBT12 proporcional = média dos ${mesesAtividade} meses anteriores × 12 (Res. CGSN 140, art. 22).`);
    }
  }
  if (!(base >= 0) || !Number.isFinite(base)) return { erro: 'Informe a receita bruta dos últimos 12 meses (RBT12), zero ou mais.' };
  if (base > SIMPLES_LIMITES.limite) return { erro: 'RBT12 acima de R$ 4,8 milhões: a empresa passa do limite do Simples Nacional (LC 123, art. 3º, II).' };

  let anexoAplicado = anexo, r = null;
  if (folha12 !== undefined && folha12 !== null && folha12 !== '') {
    if (!(folha12 >= 0) || !Number.isFinite(folha12)) return { erro: 'Folha dos últimos 12 meses inválida.' };
    // No início de atividade folha e receita são proporcionalizadas pelo mesmo número de meses: a razão não muda.
    r = inicio && mesesAtividade === 0 ? folha12 / receitaMes : folha12 / (inicio && mesesAtividade < 12 ? rbt12 : base);
    if (!Number.isFinite(r)) r = null;
  }
  if (fatorR) {
    if (anexo !== 'III' && anexo !== 'V') return { erro: 'O Fator R só decide entre os Anexos III e V.' };
    if (r === null) return { erro: 'Atividade sujeita ao Fator R: informe a folha dos últimos 12 meses (folha12).' };
    anexoAplicado = r >= SIMPLES_LIMITES.fatorR - 1e-12 ? 'III' : 'V'; // tolerância de arredondamento binário
  } else if (r !== null && anexo === 'V' && r >= SIMPLES_LIMITES.fatorR - 1e-12) {
    avisos.push('A folha passa de 28% da receita: se a atividade for sujeita ao Fator R, ela vai para o Anexo III (informe fatorR).');
  }

  const t = SIMPLES_2026[anexoAplicado];
  const f = LIMITES_SN.findIndex((l) => base <= l);
  const nominal = t.nominal[f], pd = t.deducao[f];
  const ae = f === 0 ? nominal / 100 : (base * nominal / 100 - pd) / base; // na 1ª faixa a efetiva é a nominal (PD = 0)
  const acimaSublimite = base > SIMPLES_LIMITES.sublimite;
  if (acimaSublimite) avisos.push('RBT12 acima de R$ 3,6 milhões: o ICMS ou o ISS sai do DAS e é pago por fora, direto ao estado ou ao município (LC 123, art. 13-A). A alíquota acima é a total da tabela; o DAS fica menor e não é calculado aqui.');
  return {
    anexoInformado: anexo, anexo: anexoAplicado, faixa: f + 1, rbt12: r2(base), proporcional: inicio && mesesAtividade < 12,
    aliquotaNominal: nominal, parcelaDeduzir: pd, aliquotaEfetiva: Math.round(ae * 1e8) / 1e6,
    das: acimaSublimite ? null : r2(receitaMes * ae),
    fatorR: r === null ? null : Math.floor(r * 1e6 + 1e-6) / 1e4, // em %, truncado: 27,99999% não aparece como 28%
    acimaSublimite, avisos,
  };
}

// ---------- MEI 2026: DAS-MEI, limite de faturamento e excesso ----------
// LC 123/2006, art. 18-A (§§ 1º, 2º, 3º V, 7º III e IV, 10) e art. 18-F (transportador autônomo de cargas), conferidos
// no Planalto em 10/12/2026. INSS: 5% do salário mínimo (12% para o caminhoneiro); ICMS R$ 1 e ISS R$ 5 (Receita
// Federal, notícia de 02/01/2026: R$ 81,05 de INSS com o mínimo de R$ 1.621). Excesso de até 20%: continua MEI até
// 31/12, desenquadra em 1º de janeiro seguinte e paga o "DAS de excesso" sobre a parte que passou do limite, junto
// com o DAS de janeiro do ano seguinte (art. 18-A, § 10; Res. CGSN 140, art. 115, § 8º). Acima de 20%: desenquadramento
// retroativo a 1º de janeiro (ou à abertura). Percentuais do DAS de excesso: Manual da DASN-SIMEI, item 4.7.1 — só a
// CPP e o ICMS/ISS da faixa, porque o MEI é isento de IRPJ, CSLL, PIS, Cofins e IPI (art. 18-A, § 3º, VI):
//   ICMS: 1ª faixa do Anexo I = 4% × (41,5% CPP + 34% ICMS) = 1,66 + 1,36 = 3,02%
//   ISS:  1ª faixa do Anexo III = 6% × (43,4% CPP + 33,5% ISS) = 2,60 + 2,01 = 4,61% (o manual arredonda 2,604 para 2,60)
//   Caminhoneiro: 2ª faixa do Anexo III para a CPP (11,2% × 43,4% = 4,8608%) + ICMS da 2ª faixa do Anexo I
//   (7,3% × 34% = 2,482%) = 7,3428%, ou ISS da 2ª faixa do Anexo III (11,2% × 32% = 3,584%) = 8,4448%.
// Comércio e serviços juntos: metade do excesso em cada percentual (o manual faz assim).
// LC 238/2026 (DOU de 21/10/2026): limite de R$ 110 mil em 2027 (R$ 9.166,67 por mês na abertura) e R$ 140 mil a partir
// de 2028; 2026 continua com R$ 81 mil. LC 214/2025 (Anexo VII da LC 123): em 2027 e 2028 o DAS-MEI soma CBS R$ 0,994 e
// IBS R$ 0,006 aos valores fixos.
export const MEI = {
  ano: TABELAS.ano,
  inss: 5, inssCaminhoneiro: 12, icms: 1, iss: 5,
  limite: 81000, limiteMes: 6750,
  limiteCaminhoneiro: 251600, limiteMesCaminhoneiro: 20966.67,
  tolerancia: 20,
  excesso: { icms: 3.02, iss: 4.61, caminhoneiroIcms: 7.3428, caminhoneiroIss: 8.4448 },
  partilha: { anexoI1: { cpp: 41.5, icms: 34 }, anexoIII1: { cpp: 43.4, iss: 33.5 }, anexoI2: { icms: 34 }, anexoIII2: { cpp: 43.4, iss: 32 } },
};
export const MEI_2027 = { limite: 110000, limiteMes: 9166.67, limite2028: 140000, cbs: 0.994, ibs: 0.006 };
export const MEI_ATIVIDADES = {
  comercio: 'Comércio',
  industria: 'Indústria',
  servicos: 'Serviços',
  'comercio-servicos': 'Comércio e serviços',
  caminhoneiro: 'MEI caminhoneiro (transportador autônomo de cargas)',
};

// atividade: comercio | industria | servicos | comercio-servicos | caminhoneiro;
// faturamentoAno: receita bruta do ano (opcional); mesesAtividade: meses de atividade no ano, contando o mês de abertura
// inteiro (1 a 12; padrão 12); transporteMunicipal: caminhoneiro que faz só frete dentro do município paga ISS, não ICMS.
export function meiDas({ atividade, faturamentoAno, mesesAtividade, transporteMunicipal = false } = {}) {
  atividade = String(atividade ?? '').trim().toLowerCase();
  if (!MEI_ATIVIDADES[atividade]) return { erro: 'Atividade inválida: use comercio, industria, servicos, comercio-servicos ou caminhoneiro.' };
  const vazio = (v) => v === undefined || v === null || v === '';
  const meses = vazio(mesesAtividade) ? 12 : Number(mesesAtividade);
  if (!Number.isInteger(meses) || meses < 1 || meses > 12) return { erro: 'Meses de atividade no ano: de 1 a 12, contando o mês de abertura inteiro.' };
  const temFat = !vazio(faturamentoAno);
  if (temFat && (!(Number(faturamentoAno) >= 0) || !Number.isFinite(Number(faturamentoAno)))) return { erro: 'Faturamento do ano inválido: informe zero ou mais.' };
  const cam = atividade === 'caminhoneiro';
  const temIcms = ['comercio', 'industria', 'comercio-servicos'].includes(atividade) || (cam && !transporteMunicipal);
  const temIss = ['servicos', 'comercio-servicos'].includes(atividade) || (cam && transporteMunicipal);
  const aliqInss = cam ? MEI.inssCaminhoneiro : MEI.inss;
  const inss = r2(TABELAS.salarioMinimo * aliqInss / 100);
  const icms = temIcms ? MEI.icms : 0, iss = temIss ? MEI.iss : 0;
  const mensal = r2(inss + icms + iss);
  const proporcional = meses < 12;
  const limiteMes = cam ? MEI.limiteMesCaminhoneiro : MEI.limiteMes;
  const limite = proporcional ? r2(limiteMes * meses) : cam ? MEI.limiteCaminhoneiro : MEI.limite;
  const limiteTolerancia = r2(limite * (1 + MEI.tolerancia / 100));
  const avisos = [];
  if (proporcional) avisos.push(`Ano de abertura: limite proporcional de ${limiteMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} × ${meses} ${meses === 1 ? 'mês' : 'meses'} (LC 123, art. 18-A, § 2º${cam ? ', e art. 18-F, II' : ''}).`);
  const base = {
    atividade, ano: MEI.ano, salarioMinimo: TABELAS.salarioMinimo, aliquotaInss: aliqInss,
    das: { inss, icms, iss, total: mensal }, meses, totalAno: r2(mensal * meses),
    limite, limiteMes, proporcional, limiteTolerancia,
  };
  if (!temFat) return { ...base, faturamentoAno: null, situacao: null, excesso: 0, percentualExcesso: 0, dasExcesso: null, avisos };
  const fat = r2(Number(faturamentoAno));
  const excesso = r2(Math.max(0, fat - limite));
  const percentualExcesso = limite ? r2(excesso / limite * 100) : 0;
  if (fat <= limite) {
    return { ...base, faturamentoAno: fat, situacao: 'dentro', excesso: 0, percentualExcesso: 0, folga: r2(limite - fat), dasExcesso: null, avisos };
  }
  if (fat <= limiteTolerancia) {
    // DAS de excesso: percentual da atividade sobre a parte que passou do limite (metade em cada, se comércio e serviços).
    const pIcms = cam ? MEI.excesso.caminhoneiroIcms : MEI.excesso.icms;
    const pIss = cam ? MEI.excesso.caminhoneiroIss : MEI.excesso.iss;
    const partes = temIcms && temIss ? [[excesso / 2, pIcms], [excesso - excesso / 2, pIss]] : [[excesso, temIcms ? pIcms : pIss]];
    const valor = r2(partes.reduce((s, [v, p]) => s + v * p / 100, 0));
    const aliquota = temIcms && temIss ? Math.round((pIcms + pIss) / 2 * 1e4) / 1e4 : partes[0][1];
    avisos.push(`O DAS de excesso é pago sem multa nem juros, em parcela única junto com o DAS de janeiro de ${MEI.ano + 1} (LC 123, art. 18-A, § 10: "sem acréscimos").`);
    // Transição de 2026 (limite novo de R$ 110 mil em 2027): quem passou em até 20% continua no SIMEI em 2027, sem desenquadramento.
    const transicao = MEI.ano === 2026;
    avisos.push(transicao
      ? `Regra de transição de 2026: quem passou do limite em até 20% continua automaticamente como MEI em 2027, sem desenquadramento (Resolução CGSN 140/2018, art. 144-G, incluído pela Resolução CGSN 198/2026, I). O DAS de excesso continua devido.`
      : `Comunique o desenquadramento no Portal do Simples Nacional até o último dia útil do mês seguinte ao do excesso; a partir de 1º/1/${MEI.ano + 1} a empresa passa ao Simples Nacional como microempresa (LC 123, art. 18-A, § 7º, ${proporcional ? 'IV' : 'III'}, a).`);
    return {
      ...base, faturamentoAno: fat, situacao: 'excesso-ate-20', excesso, percentualExcesso,
      dasExcesso: { aliquota, partes: partes.map(([v, p]) => ({ base: r2(v), percentual: p, valor: r2(v * p / 100) })), valor, vencimento: `junto com o DAS de janeiro de ${MEI.ano + 1}, que vence em fevereiro de ${MEI.ano + 1}` },
      desenquadramento: transicao ? null : `1º/1/${MEI.ano + 1}`, avisos,
    };
  }
  avisos.push(`Faturamento mais de 20% acima do limite: o desenquadramento vale desde ${proporcional ? 'a abertura' : `1º/1/${MEI.ano}`} e os tributos do período são recalculados pelas regras gerais do Simples Nacional, com juros e multa de mora (LC 123, art. 18-A, § 7º, ${proporcional ? 'IV' : 'III'}, b, e § 9º).`);
  if (MEI.ano === 2026) avisos.push(`Transição de 2026: se o faturamento do ano ficou em até R$ 110.000,00 (proporcional aos meses, para quem abriu em 2026), dá para pedir nova opção pelo SIMEI em janeiro de 2027; acima disso, não (Resolução CGSN 140/2018, art. 144-G, incluído pela Resolução CGSN 198/2026, II e III). O desenquadramento de 2026 continua valendo.`);
  return {
    ...base, faturamentoAno: fat, situacao: 'excesso-acima-20', excesso, percentualExcesso, dasExcesso: null,
    desenquadramento: proporcional ? 'retroativo à abertura' : `retroativo a 1º/1/${MEI.ano}`, avisos,
  };
}

// ---------- IRPF mínimo (altas rendas), declaração 2027 / ano-calendário 2026 ----------
// Lei 9.250 arts. 16-A e 16-B (Lei 15.270/2025) e minuta de IN da RFB (consulta pública até 09/12/2026).
// TM = BC × AM − IR sobre rendimentos da base; AEPF = (TM com dividendos − TM sem dividendos) / dividendos;
// redutor por empresa = dividendo × max(0, AEPJ + AEPF − AN), limitado ao IR da PF relativo aos dividendos.
export const IRPFM = { limite: 600000, teto: 1200000 };
export function aliquotaIRPFM(base) {
  if (base <= IRPFM.limite) return 0;
  if (base >= IRPFM.teto) return 10;
  return base / 60000 - 10;
}
const tmBruto = (base, irBase) => Math.max(0, base * aliquotaIRPFM(base) / 100 - irBase);

// outros: demais rendimentos que entram na base (tributáveis, exclusivos, isentos não excluídos), anual
// irOutros: IR devido na declaração + exclusivo/definitivo na fonte sobre esses rendimentos
// empresas: [{ dividendos, aepj (%), an (34|40|45) }]; irrfDividendos: retenção de 10% no ano
export function irpfMinimo({ outros = 0, irOutros = 0, empresas = [], irrfDividendos = 0 }) {
  const emp = empresas.filter((e) => e.dividendos > 0);
  const div = emp.reduce((s, e) => s + e.dividendos, 0);
  const base = outros + div;
  if (!(base > 0)) return { erro: 'Informe os rendimentos do ano.' };
  const am = aliquotaIRPFM(base);
  const tmCom = tmBruto(base, irOutros);
  const tmSem = tmBruto(outros, irOutros);
  const irDiv = Math.max(0, tmCom - tmSem);
  const aepf = div > 0 ? irDiv / div : 0;
  let red = 0;
  const porEmpresa = emp.map((e) => {
    const excesso = Math.max(0, (e.aepj ?? 0) / 100 + aepf - (e.an ?? 34) / 100);
    const r = e.aepj == null ? 0 : e.dividendos * excesso;
    red += r;
    return { dividendos: e.dividendos, aepj: e.aepj, an: e.an ?? 34, redutor: r2(r) };
  });
  red = Math.min(red, irDiv);
  const tma = Math.max(0, tmCom - red);
  const saldo = tma - irrfDividendos;
  return {
    sujeito: base > IRPFM.limite, base: r2(base), aliquota: r2(am), impostoBruto: r2(base * am / 100),
    tmAntesRedutor: r2(tmCom), aepf: r2(aepf * 100), redutor: r2(red), porEmpresa,
    impostoMinimo: r2(tma), irrfDividendos: r2(irrfDividendos), saldo: r2(saldo),
  };
}

// ---------- Aluguel em 2027: pessoa física x holding (Lucro Presumido) ----------
// LC 214/2025 arts. 251, 255, 260 e 261 (PF contribuinte, base, redutor social e redução de 70%); Decreto 12.955/2026 art. 382;
// Lei 9.249/95 (presunção de 32%, IRPJ 15% + adicional 10% acima de R$ 20 mil/mês, CSLL 9%); RIR/2018 art. 42 (exclusões do aluguel na PF).
// Valores corrigidos pelo IPCA: referências da cartilha da RFB (out/2026), até o ato oficial RFB/CGIBS.
export const ALUGUEL2027 = { limiteReceitaPF: 260500, minImoveisPF: 4, redutorSocial: 651, reducaoAliquota: 0.7, presuncao: 0.32, limiteAdicionalMes: 20000, limiteReceitaHolding: 5000000 };

// aluguel: receita mensal total; iptuCondominio: IPTU e condomínio pagos pelo locador (fora da base de IBS/CBS e do IR da PF);
// administracao: taxa da imobiliária (exclui só do IR da PF); outrosRendimentosAltos: a PF já está na faixa de 27,5% por outras rendas;
// custoHolding: contabilidade e taxas mensais da PJ.
export function aluguelPFxHolding({ aluguel, imoveis = 1, residenciais = 0, iptuCondominio = 0, administracao = 0, outrosRendimentosAltos = false, custoHolding = 0, cbsReferencia = CBS2027.referencia, a = ALUGUEL2027 }) {
  if (!(aluguel > 0)) return { erro: 'Informe o aluguel mensal recebido.' };
  if (!(imoveis >= 1)) return { erro: 'Informe quantos imóveis estão alugados.' };
  if (residenciais > imoveis) return { erro: 'Os residenciais não podem ser mais que o total de imóveis.' };
  if (aluguel * 12 > a.limiteReceitaHolding) return { erro: 'Acima de R$ 5 milhões por ano a presunção do Lucro Presumido tem acréscimo (LC 224/2025 e LC 239/2026): fora do escopo deste simulador.' };
  if (iptuCondominio + administracao >= aluguel) return { erro: 'As despesas não podem ser maiores que o aluguel.' };
  // 2027: (CBS ref − 0,1) + IBS 0,1 = referência; ambas com redução de 70% na locação.
  const aliqIbsCbs = (1 - a.reducaoAliquota) * cbsReferencia / 100;
  const baseIbsCbs = Math.max(0, aluguel - iptuCondominio - residenciais * a.redutorSocial);
  const ibsCbs = baseIbsCbs * aliqIbsCbs;
  // Pessoa física
  const contribuintePF = aluguel * 12 > a.limiteReceitaPF && imoveis >= a.minImoveisPF;
  const ibsCbsPF = contribuintePF ? ibsCbs : 0;
  const rendimentoPF = aluguel - iptuCondominio - administracao;
  const irPF = outrosRendimentosAltos ? rendimentoPF * 0.275 : irrf(rendimentoPF, 0, { permiteSimplificado: false }).imposto;
  const liquidoPF = aluguel - iptuCondominio - administracao - ibsCbsPF - irPF;
  // Holding no Lucro Presumido
  const presumido = aluguel * a.presuncao;
  const irpj = presumido * 0.15 + Math.max(0, presumido - a.limiteAdicionalMes) * 0.10;
  const csll = presumido * 0.09;
  const liquidoHolding = aluguel - iptuCondominio - administracao - ibsCbs - irpj - csll - custoHolding;
  return {
    aliquotaIbsCbs: r2(aliqIbsCbs * 100), baseIbsCbs: r2(baseIbsCbs),
    pf: { contribuinteIbsCbs: contribuintePF, ibsCbs: r2(ibsCbsPF), rendimentoTributavel: r2(rendimentoPF), ir: r2(irPF), liquido: r2(liquidoPF) },
    holding: { ibsCbs: r2(ibsCbs), irpj: r2(irpj), csll: r2(csll), custo: r2(custoHolding), liquido: r2(liquidoHolding), dividendosAcima50mil: liquidoHolding > 50000 },
    diferencaMes: r2(liquidoHolding - liquidoPF), diferencaAno: r2((liquidoHolding - liquidoPF) * 12),
    melhor: Math.abs(liquidoHolding - liquidoPF) < 0.005 ? 'empate' : liquidoHolding > liquidoPF ? 'holding' : 'pf',
  };
}

// ---------- ICMS "por dentro" com a CBS e o IBS "por fora" (transição 2027–2032) ----------
// valor: valor da mercadoria sem ICMS, sem CBS e sem IBS. A CBS e o IBS incidem sobre esse valor: a LC 214/2025, art. 12, § 2º,
// I e V, tira da base deles o próprio IBS/CBS e o ICMS. O ICMS é calculado "por dentro" (LC 87/1996, art. 13, § 1º, I).
// Dois cenários para a base do ICMS: "fora" (a CBS e o IBS não entram) e "dentro" (entram: Sefaz-SP, Respostas à Consulta
// 32303/2025 e 32931/2025, "quando efetivamente exigíveis"). O PLP 16/2025, que tiraria os dois da base, não foi votado.
export function icmsComCbsIbs({ valor, icms, cbs = CBS2027.cbs, ibs = CBS2027.ibs }) {
  if (!(valor > 0)) return { erro: 'Informe o valor da mercadoria sem tributos.' };
  if (!(icms >= 0 && icms < 100)) return { erro: 'Alíquota do ICMS: de 0% a menos de 100%.' };
  if (!(cbs >= 0 && ibs >= 0 && cbs + ibs <= 100)) return { erro: 'Alíquotas da CBS e do IBS: de 0% a 100% somadas.' };
  const a = icms / 100, t = (cbs + ibs) / 100, cbsIbs = valor * t;
  const cen = (comCbsIbs) => { const base = (valor + (comCbsIbs ? cbsIbs : 0)) / (1 - a), imp = base * a; return { baseIcms: r2(base), icms: r2(imp), cbsIbs: r2(cbsIbs), total: r2(valor + cbsIbs + imp) }; };
  const fora = cen(false), dentro = cen(true), dif = a * cbsIbs / (1 - a);
  return { valor: r2(valor), aliquotaCbsIbs: r2(cbs + ibs), fora, dentro, diferenca: r2(dif), diferencaPct: r2(dif / (valor + cbsIbs + valor * a / (1 - a)) * 100) };
}

// ---------- Preço de venda em 2027 a partir do custo (markup com CBS, IBS e ICMS) ----------
// custo: custo da mercadoria sem tributos recuperáveis (a CBS e o IBS da compra viram crédito; o ICMS da compra também, quando há crédito).
// despesas e margem: % do total cobrado do cliente (comissão, cartão, frete; lucro desejado). icms: alíquota do ICMS, por dentro (0 = sem ICMS).
// cbsIbsNaBaseIcms: true = a CBS e o IBS entram na base do ICMS (Sefaz-SP); false = não entram. Ver icmsComCbsIbs.
// Conta: total = valor × k, com k = (1 + t) ÷ (1 − a) [na base] ou 1 + t + a ÷ (1 − a) [fora]; valor = custo ÷ (1 − (despesas + margem) × k).
export function precoPorMarkup({ custo, margem = 0, despesas = 0, icms = 0, cbs = CBS2027.cbs, ibs = CBS2027.ibs, cbsIbsNaBaseIcms = true }) {
  if (!(custo > 0)) return { erro: 'Informe o custo do produto.' };
  if (!(margem >= 0 && despesas >= 0)) return { erro: 'Margem e despesas: de 0% para cima.' };
  if (!(icms >= 0 && icms < 100)) return { erro: 'Alíquota do ICMS: de 0% a menos de 100%.' };
  if (!(cbs >= 0 && ibs >= 0 && cbs + ibs <= 100)) return { erro: 'Alíquotas da CBS e do IBS: de 0% a 100% somadas.' };
  const a = icms / 100, t = (cbs + ibs) / 100, dm = (despesas + margem) / 100;
  const k = cbsIbsNaBaseIcms ? (1 + t) / (1 - a) : 1 + t + a / (1 - a);
  if (dm * k >= 1) return { erro: 'Margem e despesas somadas não cabem no preço com esses tributos. Reduza os percentuais.' };
  const valor = custo / (1 - dm * k), total = valor * k, vIcms = (valor + (cbsIbsNaBaseIcms ? valor * t : 0)) / (1 - a) * a;
  return { custo: r2(custo), valorSemTributos: r2(valor), cbsIbs: r2(valor * t), icms: r2(vIcms), total: r2(total), despesas: r2(total * despesas / 100), lucro: r2(total * margem / 100),
    markup: r2(total / custo), margemSobreValor: r2(total * margem / 100 / valor * 100) };
}

// ---------- Condomínio edilício em 2027: teste dos 80% ----------
// LC 214/2025 art. 26, § 2º; Decreto 12.955/2026 arts. 25, § 4º (teste e opção), 360, §§ 2º e 12-A, e 379 (locação e cessão de espaço: redução de 70%;
// gestão do condomínio pelo próprio condomínio: redução de 50%). Todos os valores são do mesmo período.
export function condominioIbsCbs({ taxas, aluguel = 0, servicos = 0, opta = false, ref = CBS2027.referencia }) {
  if (!(taxas > 0)) return { erro: 'Informe quanto o condomínio recebe de taxas dos moradores.' };
  if (aluguel < 0 || servicos < 0) return { erro: 'Os valores não podem ser negativos.' };
  const c = (v) => Math.round(v * 100), total = c(taxas) + c(aluguel) + c(servicos);
  const abaixo = c(taxas) * 10 < total * 8; // "menos de 80%": 80% exatos não entram
  const contribuinte = opta || abaixo;
  const al = { aluguel: ref * 0.3, servicos: ref, taxas: ref * 0.5 };
  const imposto = {
    aluguel: contribuinte ? r2(aluguel * al.aluguel / 100) : 0,
    servicos: contribuinte ? r2(servicos * al.servicos / 100) : 0,
    taxas: opta ? r2(taxas * al.taxas / 100) : 0,
  };
  return {
    total: total / 100, participacao: c(taxas) / total * 100, abaixo, contribuinte, aliquotas: al, imposto,
    totalImposto: r2(imposto.aluguel + imposto.servicos + imposto.taxas),
    folga: r2(taxas * 0.25 - aluguel - servicos), // quanto as outras receitas ainda podem subir sem passar de 20% do total
  };
}

// ---------- Crédito presumido de CBS/IBS em 2027: frete de autônomo e compra de produtor rural ----------
// Portarias Conjuntas MF/CGIBS 16 e 17/2026 (DOU de 17/12/2026, extra); fórmula CP = VO × C ÷ (1 + C) (Decreto 12.955/2026, arts. 247 e 253).
export const CREDITO_PRESUMIDO_2027 = {
  frete: { cbs: 4.48, ibs: 0.054 }, rural1: { cbs: 2.32, ibs: 0.022 }, rural2: { cbs: 2.59, ibs: 0.025 }, rural3: { cbs: 4.36, ibs: 0.040 },
  rural4: { cbs: 4.08, ibs: 0.038 }, integrado: { cbs: 1.58, ibs: 0.015 }, geral: { cbs: 3.12, ibs: 0.029 },
};
export function creditoPresumido({ valor, tipo = 'frete', t = CREDITO_PRESUMIDO_2027 }) {
  if (!(valor > 0)) return { erro: 'Informe o valor pago.' };
  const p = t[tipo];
  if (!p) return { erro: 'Escolha o tipo de compra.' };
  const cp = (x) => valor * (x / 100) / (1 + x / 100);
  const cbs = r2(cp(p.cbs)), ibs = r2(cp(p.ibs)), total = r2(cbs + ibs);
  return { percentual: p, cbs, ibs, total, liquido: r2(valor - total), contaErrada: r2(valor * (p.cbs + p.ibs) / 100) };
}

// ---------- Imóvel cedido de graça ou abaixo do mercado (holding e sócio) ----------
// Decreto 12.955/2026, arts. 5º (partes relacionadas), 364, §§ 7º e 8º (valor de mercado), 377 (redutor social) e 379 (redução de 70%);
// Ato Conjunto RFB/CGIBS 25/2026 (DOU de 23/12/2026), art. 3º: limites mensais sobre o valor de referência do imóvel.
export const USO_IMOVEL = { residencial: [0.35, 0.80], comercial: [0.45, 1.00], rural: [0.30, 0.65] };
export function imovelCedido({ valorReferencia, uso = 'residencial', cobrado = 0, cbsReferencia = CBS2027.referencia, a = ALUGUEL2027 }) {
  if (!(valorReferencia > 0)) return { erro: 'Informe o valor do imóvel.' };
  if (!(cobrado >= 0)) return { erro: 'O aluguel cobrado não pode ser negativo.' };
  const lim = USO_IMOVEL[uso];
  if (!lim) return { erro: 'Escolha o uso do imóvel.' };
  const aliq = (1 - a.reducaoAliquota) * cbsReferencia / 100;
  const ponta = (pct) => {
    const mercado = valorReferencia * pct / 100, base = Math.max(mercado, cobrado);
    const comRedutor = uso === 'residencial' ? Math.max(0, base - a.redutorSocial) * aliq : base * aliq;
    return { pct, mercado: r2(mercado), base: r2(base), imposto: r2(base * aliq), impostoAno: r2(base * aliq * 12), comRedutor: r2(comRedutor) };
  };
  const min = ponta(lim[0]), max = ponta(lim[1]);
  return { aliquota: r2(aliq * 100), min, max, situacao: cobrado >= max.mercado ? 'acima' : cobrado >= min.mercado ? 'dentro' : 'abaixo' };
}

// ---------- Energia solar (geração distribuída) com a regra do Fio B ----------
// Lei 14.300/2022 (https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14300.htm):
//  art. 27: sistemas não abrangidos pelo art. 26 (pedido de acesso após 07/01/2023) pagam, sobre toda a energia
//    compensada, um percentual das componentes de remuneração, depreciação e O&M da distribuição (TUSD Fio B):
//    15% (2023), 30% (2024), 45% (2025), 60% (2026), 75% (2027), 90% (2028); art. 17 a partir de 2029 (inciso VII).
//  art. 17: depois da transição, incidem as componentes não associadas ao custo da energia, abatidos os benefícios
//    da GD. A ANEEL ainda não definiu a valoração: o percentual de 2029 em diante é PREMISSA (padrão 100% do Fio B).
//  art. 26: quem já tinha sistema ou pediu acesso até 07/01/2023 fica na regra antiga até 31/12/2045.
// REN ANEEL 1.000/2021, com a REN 1.059/2023:
//  art. 291: custo de disponibilidade = 30 kWh (mono ou bifásico a 2 condutores), 50 kWh (bifásico a 3) ou 100 kWh (trifásico).
//  art. 290: grupo B sem GD paga o maior valor entre o consumo e o custo de disponibilidade.
//  art. 655-I: grupo B no SCEE paga o maior valor entre o custo de disponibilidade e [consumo da rede não compensado
//    × tarifa cheia + energia compensada × tarifa do SCEE]; a energia compensada é limitada ao consumo da rede (§ 2º, II).
//  Energia consumida no instante da geração não passa pelo medidor: não é "consumida da rede" nem "compensada",
//  logo não paga Fio B (a cobrança do art. 27 incide só sobre a energia compensada).
// Regra antiga (art. 26, § 1º, I + art. 16): tarifa cheia só sobre a diferença positiva consumo − injeção,
//  com o custo de disponibilidade como piso.
export const SOLAR = {
  fioB: { 2023: 15, 2024: 30, 2025: 45, 2026: 60, 2027: 75, 2028: 90 }, // % do Fio B, art. 27 incisos I a VI
  disponibilidade: { mono: 30, bi: 50, tri: 100 }, // kWh, REN 1.000/2021 art. 291
  limiteMicroKw: 75, // microgeração: até 75 kW (Lei 14.300, art. 1º, XI)
  diasMes: 30,
};

// Percentual do Fio B cobrado sobre a energia compensada no ano (em %).
export function percentualFioB(ano, aPartirDe2029 = 100) {
  if (ano >= 2029) return aPartirDe2029;
  return SOLAR.fioB[ano] ?? 0;
}

// Parcela do Fio B na tarifa B1 residencial (sem tributos), dados abertos da ANEEL "Componentes Tarifárias",
// tarifas de aplicação vigentes em 08/12/2026, R$/MWh. Mediana das 97 distribuidoras: 31,6%; média: 29,9%.
export const FIOB_DISTRIBUIDORAS = [
  ['Celesc (SC)', 132.79, 414.04, 345.71],
  ['Neoenergia Brasília (DF)', 151.79, 453.47, 380.82],
  ['EDP SP', 188.07, 469.44, 332.24],
  ['Light (RJ)', 225.35, 578.56, 302.0],
  ['Enel SP (Eletropaulo)', 212.08, 472.42, 316.96],
  ['CPFL Paulista (SP)', 200.53, 449.25, 290.2],
  ['Copel (PR)', 214.54, 457.17, 310.85],
  ['Cemig (MG)', 268.19, 593.08, 310.21],
  ['Equatorial Goiás', 302.28, 617.38, 337.01],
  ['RGE (RS)', 300.4, 588.5, 356.11],
  ['Neoenergia Pernambuco', 260.68, 535.21, 263.65],
  ['Enel RJ', 361.02, 731.72, 329.38],
  ['Energisa MT', 315.1, 605.28, 294.14],
  ['Equatorial Pará', 379.35, 754.3, 288.92],
  ['Coelba (BA)', 349.53, 620.08, 257.65],
  ['Enel CE', 283.71, 488.49, 213.26],
  ['Equatorial Piauí', 490.76, 792.79, 212.54],
].map(([nome, fioB, tusd, te]) => ({ nome, fioB, tusd, te, percentual: Math.round((fioB / (tusd + te)) * 1000) / 10 }));

// Taxa interna de retorno anual (bisseção). Fluxos: [−investimento, economia ano 1, ...]. null se não houver retorno.
export function tir(fluxos) {
  const vpl = (r) => fluxos.reduce((s, f, i) => s + f / (1 + r) ** i, 0);
  if (vpl(0) <= 0) return null;
  let lo = 0, hi = 10;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (vpl(m) > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// Percentuais em % (ex.: fioB 30 = 30% da tarifa com tributos). consumo em kWh/mês, tarifa em R$/kWh com tributos.
// Modelo de mês médio: a tarifa vale o ano todo e reajusta de um ano para o outro; o sistema começa em janeiro de `ano`.
// Padrões (todos editáveis no formulário). Fontes:
//  tarifa 1,00: tarifa média residencial de R$ 762,48/MWh sem tributos (MME, Informativo Tarifário, maio/2026) + ~25% de ICMS e PIS/Cofins (aprox.);
//  fioB 30: mediana de 31,6% e média de 29,9% da TUSD Fio B ÷ (TUSD + TE), B1 residencial, ANEEL dados abertos (vigentes em 08/12/2026);
//  hsp 4,5: conservador; médias anuais do Atlas Brasileiro de Energia Solar, 2ª ed. (INPE, 2017) entre ~4,5 (Sul) e 5,5 (Nordeste);
//  pr 80: premissa usual de perdas (temperatura, sujeira, cabos, inversor); simultaneidade 30: faixa de 30% a 40% citada para residências (estimativa);
//  custoWp 2,91: Greener, sistema residencial de 4 kWp, preço final em jun/2026 (via pv magazine, 26/09/2026);
//  reajuste 5: conservador; a tarifa residencial média "mais que dobrou" em dez anos (MME, Informativo Tarifário 2026), acima de 7% ao ano;
//  degradacao 0,5: perda anual típica de módulos (Jordan & Kurtz, NREL, 2013); vida 25: garantia de desempenho usual dos módulos.
export const SOLAR_PADROES = { tarifa: 1.0, fioB: 30, ligacao: 'bi', hsp: 4.5, pr: 80, simultaneidade: 30, custoWp: 2.91, ano: 2027, reajuste: 5, degradacao: 0.5, vida: 25, fioB2029: 100 };
const P = SOLAR_PADROES;

export function solarFioB({ consumo, tarifa, fioB = P.fioB, ligacao = P.ligacao, hsp = P.hsp, pr = P.pr, simultaneidade = P.simultaneidade, custoWp = P.custoWp, ano = P.ano, reajuste = P.reajuste, degradacao = P.degradacao, vida = P.vida, kwp, fioB2029 = P.fioB2029 }) {
  if (!(consumo > 0)) return { erro: 'Informe o consumo médio mensal em kWh (está na conta de luz).' };
  if (!(tarifa > 0)) return { erro: 'Informe a tarifa em R$ por kWh, com tributos.' };
  if (!(hsp > 0) || !(pr > 0) || pr > 100) return { erro: 'Confira a irradiação e o rendimento do sistema.' };
  if (!(fioB >= 0) || fioB > 100 || !(simultaneidade >= 0) || simultaneidade > 100) return { erro: 'Os percentuais devem ficar entre 0 e 100.' };
  if (!(vida >= 1) || vida > 40) return { erro: 'A vida útil deve ficar entre 1 e 40 anos.' };
  const disp = SOLAR.disponibilidade[ligacao];
  if (!disp) return { erro: 'Escolha o tipo de ligação.' };
  const kwpCalc = consumo / (hsp * SOLAR.diasMes * (pr / 100));
  const potencia = r2(kwp > 0 ? kwp : kwpCalc);
  if (potencia > SOLAR.limiteMicroKw) return { erro: 'Acima de 75 kW já é minigeração, com outras regras. Este simulador cobre microgeração.' };
  const investimento = r2(potencia * 1000 * custoWp);
  const geracaoMes1 = potencia * hsp * SOLAR.diasMes * (pr / 100);
  const anos = [];
  let acumulado = -investimento;
  let payback = null;
  for (let y = 1; y <= vida; y++) {
    const anoCal = ano + y - 1;
    const t = tarifa * (1 + reajuste / 100) ** (y - 1);
    const p = percentualFioB(anoCal, fioB2029) / 100;
    const g = geracaoMes1 * (1 - degradacao / 100) ** (y - 1);
    const auto = Math.min(g * simultaneidade / 100, consumo); // simultâneo: não passa pelo medidor
    const injetada = g - auto;
    const daRede = consumo - auto;
    const compensada = Math.min(injetada, daRede); // REN 1.000, art. 655-I, § 2º, II
    const contaSem = Math.max(consumo, disp) * t; // art. 290
    const contaCom = Math.max(disp * t, (daRede - compensada) * t + compensada * p * (fioB / 100) * t); // art. 655-I
    const contaAntiga = Math.max(disp, daRede - compensada) * t; // art. 26, § 1º, I
    const economia = 12 * (contaSem - contaCom);
    if (payback === null && economia > 0 && acumulado + economia >= 0) payback = y - 1 + -acumulado / economia;
    acumulado += economia;
    anos.push({
      ano: anoCal, percentualFioB: p * 100, tarifa: r2(t), geracaoMes: r2(g), autoconsumoMes: r2(auto), compensadaMes: r2(compensada),
      sobraCreditoMes: r2(injetada - compensada), contaSem: r2(contaSem), contaCom: r2(contaCom), contaRegraAntiga: r2(contaAntiga),
      economia: r2(economia), custoFioB: r2(12 * (contaCom - contaAntiga)), acumulado: r2(acumulado),
    });
  }
  const economiaTotal = anos.reduce((s, a) => s + a.economia, 0);
  const taxa = tir([-investimento, ...anos.map((a) => a.economia)]);
  const pb = payback === null ? null : Math.round(payback * 10) / 10;
  return {
    kwp: potencia, kwpSugerido: r2(kwpCalc), investimento, disponibilidadeKwh: disp, anos,
    ano1: anos[0], payback: pb,
    economiaTotal: r2(economiaTotal), saldo: r2(economiaTotal - investimento),
    custoFioBTotal: r2(anos.reduce((s, a) => s + a.custoFioB, 0)),
    tir: taxa === null ? null : Math.round(taxa * 1000) / 10,
    veredito: pb === null ? 'nao' : pb <= 5 ? 'sim' : pb <= 10 ? 'talvez' : 'nao',
  };
}

// ---------- Aposentadoria do INSS (RGPS, segurado urbano) depois da Reforma da Previdência ----------
// Especificação completa, com fontes e exemplos: produtos/aposentadoria/ESPEC.md.
// EC 103/2019 (https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/emc103.htm):
//  art. 15 pontos; art. 16 idade mínima progressiva; art. 17 pedágio de 50% (fator previdenciário);
//  art. 18 transição da aposentadoria por idade; art. 19 regra permanente; art. 20 pedágio de 100%;
//  art. 26 média de 100% dos salários desde 07/1994 e coeficiente 60% + 2% por ano acima de 20 (H) / 15 (M) anos.
// Decreto 3.048/1999, arts. 188-E a 188-L (Decreto 10.410/2020) e art. 53 (Decreto 10.491/2020: "cada ano").
// Lei 8.213/1991, art. 29 §§ 2º, 7º, 8º e 9º; Lei 9.876/1999 (fórmula do fator previdenciário).
// Convenção (ESPEC §5.2): tudo em MESES COMPLETOS (a lei apura em dias); a exigência de cada regra é a do ano civil da data.
export const APOSENTADORIA = {
  ano: TABELAS.ano,
  salarioMinimo: TABELAS.salarioMinimo, // TABELAS.fontes.salarioMinimo (piso do benefício: CF art. 201 § 2º)
  teto: TABELAS.inss.at(-1).ate, // TABELAS.fontes.inss
  reforma: '2019-11-13', // EC 103/2019 publicada e em vigor em 13/11/2019
  aliquotaFator: 0.31, // Lei 9.876/1999, anexo; Decreto 3.048, art. 188-E § 2º
  bonusMulherFator: 5, // anos somados ao TC da mulher no fator (Lei 8.213, art. 29 § 9º, I)
  tabuaIBGE: 'Tábua Completa de Mortalidade 2025, Ambos os Sexos (IBGE, publicada em 27/11/2026)',
};

// Expectativa de sobrevida E(x), ambos os sexos, IBGE Tábua Completa de Mortalidade 2025 (Anexo, coluna E(X)),
// https://biblioteca.ibge.gov.br/visualizacao/periodicos/3097/tcmb_2025.pdf (conferida no PDF em 08/12/2026).
// Vale para requerimentos a partir da publicação (Decreto 3.048, art. 188-E § 4º). Idades 40 a 80.
export const EXPECTATIVA_IBGE_2025 = {
  40: 40.0, 41: 39.1, 42: 38.2, 43: 37.3, 44: 36.4, 45: 35.5, 46: 34.6, 47: 33.7, 48: 32.8, 49: 31.9,
  50: 31.1, 51: 30.2, 52: 29.3, 53: 28.5, 54: 27.6, 55: 26.8, 56: 26.0, 57: 25.2, 58: 24.3, 59: 23.5,
  60: 22.7, 61: 21.9, 62: 21.2, 63: 20.4, 64: 19.6, 65: 18.9, 66: 18.2, 67: 17.4, 68: 16.7, 69: 16.0,
  70: 15.3, 71: 14.7, 72: 14.0, 73: 13.3, 74: 12.6, 75: 12.0, 76: 11.4, 77: 10.8, 78: 10.2, 79: 9.6, 80: 9.1,
};

// Pontos exigidos no ano (EC 103, art. 15 § 1º): 86 (M) / 96 (H) em 2019, +1 por ano desde 2020, até 100 / 105.
export function pontosExigidos(ano, sexo) {
  const passos = Math.max(0, ano - 2019);
  return sexo === 'F' ? Math.min(100, 86 + passos) : Math.min(105, 96 + passos);
}
// Idade mínima progressiva, em meses (EC 103, art. 16 § 1º): 56 (M) / 61 (H) anos em 2019, +6 meses por ano, até 62 / 65.
export function idadeProgressivaMeses(ano, sexo) {
  const passos = Math.max(0, ano - 2019);
  return sexo === 'F' ? Math.min(62 * 12, 56 * 12 + 6 * passos) : Math.min(65 * 12, 61 * 12 + 6 * passos);
}
// Idade da transição por idade, em meses (EC 103, art. 18 § 1º): mulher 60 anos em 2019, +6 meses por ano, até 62; homem 65.
export function idadeArt18Meses(ano, sexo) {
  return sexo === 'F' ? Math.min(62 * 12, 60 * 12 + 6 * Math.max(0, ano - 2019)) : 65 * 12;
}
// Coeficiente do art. 26 § 2º e § 5º: 60% + 2 pontos por ano COMPLETO de TC acima de 20 (H) ou 15 (M). Sem limite de 100%.
export function coeficienteINSS(tcMeses, limiteAnos) {
  return (60 + 2 * Math.max(0, Math.floor(tcMeses / 12) - limiteAnos)) / 100; // em centésimos: evita 0,8999…
}
// Fator previdenciário (Lei 9.876/1999; Decreto 3.048, art. 188-E). Es da idade completa (inteira) na tábua.
export function fatorPrevidenciario({ idadeMeses, tcMeses, sexo, tabua = EXPECTATIVA_IBGE_2025 }) {
  const es = tabua[Math.floor(idadeMeses / 12)];
  if (!es) return null; // idade fora da tabela embutida
  const tc = tcMeses / 12 + (sexo === 'F' ? APOSENTADORIA.bonusMulherFator : 0);
  const id = idadeMeses / 12;
  const a = APOSENTADORIA.aliquotaFator;
  return { fator: ((tc * a) / es) * (1 + (id + tc * a) / 100), es };
}

const isoData = (dt) => dt.toISOString().slice(0, 10);
const parseData = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ''));
  if (!m) return null;
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return dt.getUTCMonth() === +m[2] - 1 ? dt : null;
};
// Meses completos entre a e b (b ≥ a): o mês só se completa no mesmo dia do mês (ou depois).
const mesesCompletos = (a, b) => (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
const am = (meses) => ({ anos: Math.floor(meses / 12), meses: meses % 12 });

export const REGRAS_APOSENTADORIA = {
  art15: { nome: 'Pontos', artigo: 'EC 103, art. 15' },
  art16: { nome: 'Idade mínima progressiva', artigo: 'EC 103, art. 16' },
  art17: { nome: 'Pedágio de 50%', artigo: 'EC 103, art. 17' },
  art18: { nome: 'Transição por idade', artigo: 'EC 103, art. 18' },
  art19: { nome: 'Regra permanente', artigo: 'EC 103, art. 19' },
  art20: { nome: 'Pedágio de 100%', artigo: 'EC 103, art. 20' },
};

// nascimento e dataReferencia em 'AAAA-MM-DD'; sexo 'F' ou 'M'; tempos em meses; mediaSalarial em R$ de hoje.
// filiadoAte2019: começou a contribuir até 13/11/2019 (padrão: se informou tempo até essa data).
export function aposentadoriaINSS({ nascimento, sexo, contribAte13nov2019Meses = 0, contribHojeMeses, mediaSalarial, dataReferencia, continuaContribuindo = true, filiadoAte2019, idadeLimite = 80 }) {
  const A = APOSENTADORIA;
  const nasc = parseData(nascimento);
  const ref = parseData(dataReferencia);
  if (!ref) return { erro: 'Data da simulação inválida.' };
  if (!nasc) return { erro: 'Informe a data de nascimento.' };
  if (nasc >= ref) return { erro: 'A data de nascimento precisa ser anterior a hoje.' };
  if (sexo !== 'F' && sexo !== 'M') return { erro: 'Escolha o sexo do cadastro no INSS.' };
  const tc19 = contribAte13nov2019Meses, tcHoje = contribHojeMeses;
  if (!Number.isInteger(tc19) || !Number.isInteger(tcHoje) || tc19 < 0 || tcHoje < 0) return { erro: 'Informe o tempo de contribuição em anos e meses inteiros.' };
  if (!(mediaSalarial > 0)) return { erro: 'Informe a média dos seus salários de contribuição desde julho de 1994.' };
  const filiado = filiadoAte2019 ?? tc19 > 0;
  if (filiado && tc19 > tcHoje) return { erro: 'O tempo até 13/11/2019 não pode ser maior que o tempo total de hoje.' };
  const idadeHoje = mesesCompletos(nasc, ref);
  if (idadeHoje < 14 * 12) return { erro: 'Confira a data de nascimento.' };
  const reforma = parseData(A.reforma);
  const avisos = [];
  if (tcHoje > idadeHoje - 14 * 12) avisos.push('O tempo de contribuição informado passa da sua idade menos 14 anos. Confira os números no CNIS.');
  if (filiado && ref > reforma && tcHoje - tc19 > mesesCompletos(reforma, ref) + 1) avisos.push('Você informou mais tempo de contribuição depois de 13/11/2019 do que o tempo que passou desde então. Confira os números no CNIS.');
  if (!filiado && tcHoje > mesesCompletos(reforma, ref) + 1) avisos.push('Quem começou a contribuir depois de 13/11/2019 não pode ter mais tempo de contribuição do que o tempo desde então. Se você já contribuía antes, marque "sim".');
  const media = Math.min(mediaSalarial, A.teto);
  const mediaLimitada = mediaSalarial > A.teto;
  const F = sexo === 'F';
  const B = F ? 360 : 420; // 30 ou 35 anos de TC, em meses
  const L = F ? 15 : 20; // anos a partir dos quais o coeficiente sobe 2% por ano
  if (filiado && tc19 >= B) avisos.push('Você já tinha o tempo mínimo em 13/11/2019 e pode ter direito adquirido às regras antigas (EC 103, art. 3º), que não são simuladas aqui. Confira no Meu INSS.');
  if (filiado && F && tc19 >= 180 && mesesCompletos(nasc, reforma) >= 60 * 12) avisos.push('Você já tinha 60 anos e 15 de contribuição em 13/11/2019: pode ter direito adquirido à aposentadoria por idade pela regra antiga (EC 103, art. 3º).');
  if (filiado && !F && tc19 >= 180 && mesesCompletos(nasc, reforma) >= 65 * 12) avisos.push('Você já tinha 65 anos e 15 de contribuição em 13/11/2019: pode ter direito adquirido à aposentadoria por idade pela regra antiga (EC 103, art. 3º).');

  // Requisitos de cada regra (data dt, idade e TC em meses na data, ano civil da data).
  const regras = {};
  const nao = (id, motivo) => { regras[id] = { id, ...REGRAS_APOSENTADORIA[id], aplicavel: false, motivo }; };
  const def = (id, cumpre, calc) => { regras[id] = { id, ...REGRAS_APOSENTADORIA[id], aplicavel: true, cumpre, calc }; };
  const coef = (tc) => ({ coeficiente: coeficienteINSS(tc, L) });
  if (!filiado) {
    for (const id of ['art15', 'art16', 'art17', 'art18', 'art20']) nao(id, 'As regras de transição valem só para quem começou a contribuir até 13/11/2019.');
    // art. 19: 62 (M) / 65 (H) anos + 15 (M) / 20 (H) anos de TC
    def('art19', (i, t) => i >= (F ? 62 : 65) * 12 && t >= (F ? 15 : 20) * 12, (i, t) => coef(t));
  } else {
    nao('art19', F ? 'Quem já contribuía até 13/11/2019 usa a transição do art. 18, com a mesma idade e o mesmo tempo mínimo.' : 'Quem já contribuía até 13/11/2019 usa a transição do art. 18: mesma idade (65 anos), mas só 15 anos de contribuição, em vez de 20.');
    def('art15', (i, t, ano) => t >= B && i + t >= pontosExigidos(ano, sexo) * 12, (i, t) => coef(t));
    def('art16', (i, t, ano) => t >= B && i >= idadeProgressivaMeses(ano, sexo), (i, t) => coef(t));
    // art. 17: só quem tinha MAIS de 28 (M) / 33 (H) anos em 13/11/2019; TC ≥ B + 50% do que faltava; sem idade mínima.
    if (tc19 > B - 24) {
      const exigido = B + 0.5 * Math.max(0, B - tc19);
      def('art17', (i, t) => t >= exigido, (i, t) => {
        const f = fatorPrevidenciario({ idadeMeses: i, tcMeses: t, sexo });
        return f ? { fator: f.fator, expectativa: f.es } : { fator: null };
      });
      regras.art17.tcExigidoMeses = exigido;
    } else nao('art17', `Só vale para quem tinha mais de ${F ? 28 : 33} anos de contribuição em 13/11/2019.`);
    def('art18', (i, t, ano) => t >= 180 && i >= idadeArt18Meses(ano, sexo), (i, t) => coef(t));
    // art. 20: 57 (M) / 60 (H) anos + TC ≥ B + 100% do que faltava em 13/11/2019; benefício de 100% da média.
    const exigido20 = B + Math.max(0, B - tc19);
    def('art20', (i, t) => t >= exigido20 && i >= (F ? 57 : 60) * 12, () => ({ coeficiente: 1 }));
    regras.art20.tcExigidoMeses = exigido20;
  }

  // Varredura diária a partir da data da simulação (ESPEC §5.2), até a véspera dos (idadeLimite + 1) anos:
  // depois disso a regra é tratada como fora do horizonte útil (e a tábua embutida vai só até 80 anos).
  const pendentes = Object.values(regras).filter((r) => r.aplicavel);
  const fim = addDias(addMeses(nasc, 12 * (idadeLimite + 1)), -1);
  for (let dt = ref; pendentes.some((r) => !r.data) && dt <= fim; dt = addDias(dt, 1)) {
    const i = mesesCompletos(nasc, dt);
    const t = continuaContribuindo ? tcHoje + mesesCompletos(ref, dt) : tcHoje;
    const ano = dt.getUTCFullYear();
    for (const r of pendentes) {
      if (r.data || !r.cumpre(i, t, ano)) continue;
      const c = r.calc(i, t);
      const bruto = c.fator === undefined ? media * c.coeficiente : c.fator === null ? null : media * c.fator;
      Object.assign(r, {
        data: isoData(dt), jaCumpre: dt.getTime() === ref.getTime(), idadeMeses: i, tcMeses: t, idade: am(i), tc: am(t),
        coeficiente: c.coeficiente ?? null, fator: c.fator ?? null, expectativa: c.expectativa ?? null,
        valor: bruto === null ? null : r2(Math.min(A.teto, Math.max(A.salarioMinimo, bruto))),
        noPiso: bruto !== null && bruto < A.salarioMinimo, noTeto: bruto !== null && bruto > A.teto,
      });
    }
  }
  const lista = ['art19', 'art18', 'art16', 'art15', 'art17', 'art20'].map((id) => regras[id]).filter(Boolean);
  for (const r of lista) {
    delete r.cumpre; delete r.calc;
    if (r.aplicavel && !r.data) r.motivo = continuaContribuindo ? `Só seria cumprida depois dos ${idadeLimite} anos.` : 'Não é cumprida com o tempo de contribuição de hoje, se você parar de contribuir.';
    if (r.aplicavel && r.data && r.valor === null) r.motivo = 'Idade fora da tábua do IBGE embutida (40 a 80 anos): valor não estimado.';
  }
  const comValor = lista.filter((r) => r.data && r.valor !== null);
  const maisCedo = [...comValor].sort((a, b) => a.data.localeCompare(b.data) || b.valor - a.valor)[0] ?? null;
  const maiorValor = [...comValor].sort((a, b) => b.valor - a.valor || a.data.localeCompare(b.data))[0] ?? null;
  let espera = null;
  if (maisCedo && maiorValor && maiorValor.valor > maisCedo.valor) {
    const meses = mesesCompletos(parseData(maisCedo.data), parseData(maiorValor.data));
    const ganho = r2(maiorValor.valor - maisCedo.valor);
    // Meses de benefício maior para recuperar o que deixou de receber esperando (sem juros nem reajuste).
    espera = { meses, ganhoMensal: ganho, deixaDeReceber: r2(maisCedo.valor * meses), mesesParaCompensar: Math.ceil((maisCedo.valor * meses) / ganho) };
  }
  return {
    dataReferencia: isoData(ref), idadeHoje: am(idadeHoje), tcHoje: am(tcHoje), filiadoAte2019: filiado,
    media: r2(media), mediaLimitada, regras: lista, maisCedo: maisCedo?.id ?? null, maiorValor: maiorValor?.id ?? null, espera, avisos,
  };
}

// ---------- Crédito presumido de CBS sobre o estoque de abertura (2027) ----------
// LC 214/2025 art. 381; Decreto 12.955/2026 arts. 605–611 (redação do Dec. 13.194/2026); NT EFD-Contribuições 013/2026
// (registro F150 e Anexo V). Textos conferidos em produtos/estoque-cbs/.
export const ESTOQUE_CBS = {
  inventario: '2026-12-31', prazo: '2027-06-30', parcelas: 12,
  nacional: { pis: 1.65, cofins: 7.6 },
  // Alíquotas gerais do PIS/Cofins-Importação (Lei 10.865/2004, art. 8º), sem o adicional do § 21. Item com alíquota
  // específica na importação informa a sua.
  importado: { pis: 2.1, cofins: 9.65 },
  descricoes: {
    1: ['nacional', 'Bens nacionais: estoque do regime cumulativo (Lucro Presumido ou Arbitrado)'],
    2: ['importado', 'Bens importados: estoque do regime cumulativo'],
    3: ['nacional', 'Bens nacionais: parcela cumulativa do regime misto (Lucro Real com receitas cumulativas)'],
    4: ['importado', 'Bens importados: parcela cumulativa do regime misto'],
    5: ['nacional', 'Medicamentos com PIS/Cofins monofásico ou por substituição na compra (Lei 10.147/2000)'],
    6: ['nacional', 'Veículos, autopeças, pneus e câmaras com incidência monofásica (Lei 10.485/2002)'],
    7: ['nacional', 'Bens do art. 43 da MP 2.158-35/2001 (substituição tributária)'],
    8: ['nacional', 'Cigarros (art. 53 da Lei 9.532/1997)'],
  },
};

// itens: [{ descricao, ncm, quantidade, custoUnitario | valor, codigo (Anexo V), semDireito, devolvido, aliqPis, aliqCofins }]
// devolvido: valor do item devolvido a partir de 1º/01/2027 e antes de transmitir o F150; soma no campo 04 (NT 013/2026).
// Devolve a memória por item, as linhas do F150 (uma por código e alíquota) e as 12 parcelas.
export function creditoEstoqueCBS(itens) {
  if (!Array.isArray(itens) || !itens.length) return { erro: 'Informe ao menos um item do estoque.' };
  const E = ESTOQUE_CBS; const memoria = []; const linhas = new Map();
  for (const [n, it] of itens.entries()) {
    const ref = `Item ${n + 1}${it.descricao ? ` (${String(it.descricao).slice(0, 40)})` : ''}`;
    const codigo = Number(it.codigo ?? 1);
    const desc = E.descricoes[codigo];
    if (!desc) return { erro: `${ref}: código de descrição do estoque inválido (use de 1 a 8 da tabela do F150; itens com alíquota por unidade, códigos 21 e 41, ficam fora desta conta).` };
    const origem = desc[0];
    // Valor de cada item arredondado em centavos, como no Livro de Inventário; as linhas somam esses valores.
    const valor = r2(it.valor !== undefined && it.valor !== '' ? Number(it.valor) : Number(it.quantidade) * Number(it.custoUnitario));
    if (!Number.isFinite(valor) || valor < 0) return { erro: `${ref}: informe quantidade e custo unitário (ou o valor) sem números negativos.` };
    const padrao = E[origem];
    const aliqPis = origem === 'importado' && it.aliqPis !== undefined && it.aliqPis !== '' ? Number(it.aliqPis) : padrao.pis;
    const aliqCofins = origem === 'importado' && it.aliqCofins !== undefined && it.aliqCofins !== '' ? Number(it.aliqCofins) : padrao.cofins;
    if (!(aliqPis >= 0 && aliqCofins >= 0)) return { erro: `${ref}: alíquotas da importação inválidas.` };
    const semDireito = Boolean(it.semDireito);
    const devolvido = Number(it.devolvido ?? 0);
    if (!(devolvido >= 0)) return { erro: `${ref}: valor devolvido inválido.` };
    const fora = semDireito ? valor : Math.min(valor, r2(devolvido));
    const base = r2(valor - fora);
    memoria.push({
      descricao: it.descricao ?? '', ncm: it.ncm ?? '', quantidade: it.quantidade ?? null, custoUnitario: it.custoUnitario ?? null,
      valor, codigo, origem, semDireito, motivo: semDireito ? it.motivo ?? '' : '', devolvido: semDireito ? 0 : fora, aliqPis, aliqCofins,
      base: r2(base), credito: r2(base * (aliqPis + aliqCofins) / 100),
    });
    const chave = `${codigo}|${aliqPis}|${aliqCofins}`;
    const l = linhas.get(chave) ?? { codigo, descricao: desc[1], origem, aliqPis, aliqCofins, total: 0, semDireito: 0, itens: 0 };
    l.total += valor; l.semDireito += fora; l.itens += 1;
    linhas.set(chave, l);
  }
  // Campos do F150 com duas casas, na ordem do leiaute: 05 = 03 − 04; 06 = 05 / 12; 09 = 06 × 08 / 100; 12 = 06 × 11 / 100.
  // Linha só com estoque: item que arredonda para R$ 0,00 não gera registro vazio.
  const f150 = [...linhas.values()].filter((l) => r2(l.total) > 0).sort((a, b) => a.codigo - b.codigo || a.aliqPis - b.aliqPis).map((l) => {
    const VL_TOT_EST = r2(l.total), EST_IMP = r2(l.semDireito), VL_BC_EST = r2(VL_TOT_EST - EST_IMP);
    const VL_BC_MEN_EST = r2(VL_BC_EST / E.parcelas);
    const VL_CRED_PIS = r2(VL_BC_MEN_EST * l.aliqPis / 100), VL_CRED_COFINS = r2(VL_BC_MEN_EST * l.aliqCofins / 100);
    return { REG: 'F150', NAT_BC_CRED: '18', VL_TOT_EST, EST_IMP, VL_BC_EST, VL_BC_MEN_EST, CST_PIS: '50', ALIQ_PIS: l.aliqPis, VL_CRED_PIS, CST_COFINS: '50', ALIQ_COFINS: l.aliqCofins, VL_CRED_COFINS, DESC_EST: String(l.codigo), descricao: l.descricao, origem: l.origem, itens: l.itens, mensal: r2(VL_CRED_PIS + VL_CRED_COFINS) };
  });
  const parcela = r2(f150.reduce((s, l) => s + l.mensal, 0));
  const direto = r2(memoria.reduce((s, m) => s + m.base * (m.aliqPis + m.aliqCofins) / 100, 0));
  return {
    itens: memoria, f150, parcela, parcelas: E.parcelas, total: r2(parcela * E.parcelas), direto,
    estoque: r2(memoria.reduce((s, m) => s + m.valor, 0)), semDireito: r2(memoria.reduce((s, m) => s + m.valor - m.base, 0)),
    prazo: E.prazo, inventario: E.inventario,
  };
}

// Linha do registro F150 no formato da EFD (campos separados por |, valores com vírgula). COD_CTA fica vazio.
export function linhaF150(l) {
  const v = (x, casas = 2) => Number(x).toFixed(casas).replace('.', ',');
  return `|F150|18|${v(l.VL_TOT_EST)}|${v(l.EST_IMP)}|${v(l.VL_BC_EST)}|${v(l.VL_BC_MEN_EST)}|${l.CST_PIS}|${v(l.ALIQ_PIS, 4)}|${v(l.VL_CRED_PIS)}|${l.CST_COFINS}|${v(l.ALIQ_COFINS, 4)}|${v(l.VL_CRED_COFINS)}|${l.DESC_EST}||`;
}

// ---------- Declaração de ajuste anual IRPF 2027 (ano-calendário 2026) ----------
// Tabela anual, limites e redução anual (art. 11-A da Lei 9.250, incluído pela Lei 15.270/2025),
// conferidos na página da Receita "Tabelas 2026" (meu-imposto-de-renda/tabelas/2026).
export const IRPF2027 = {
  tabela: [
    { ate: 29145.6, aliquota: 0, deduzir: 0 },
    { ate: 33919.8, aliquota: 0.075, deduzir: 2185.92 },
    { ate: 45012.6, aliquota: 0.15, deduzir: 4729.91 },
    { ate: 55976.16, aliquota: 0.225, deduzir: 8105.85 },
    { ate: Infinity, aliquota: 0.275, deduzir: 10904.66 },
  ],
  dependente: 2275.08,
  educacaoPorPessoa: 3561.5,
  simplificado: { percentual: 0.2, limite: 17640 },
  pgblLimite: 0.12,
  reducao: { isencaoAte: 60000, maximo: 2694.15, faixaAte: 88200, a: 8429.73, b: 0.095575 },
};

export function impostoAnualTabela(base, t = IRPF2027) {
  if (base <= 0) return 0;
  const f = t.tabela.find((x) => base <= x.ate);
  return Math.max(0, base * f.aliquota - f.deduzir);
}

export function reducaoAnual(rendimentos, imposto, t = IRPF2027) {
  const { isencaoAte, maximo, faixaAte, a, b } = t.reducao;
  if (rendimentos <= isencaoAte) return Math.min(imposto, maximo);
  if (rendimentos <= faixaAte) return Math.min(imposto, Math.max(0, a - b * rendimentos));
  return 0;
}

/**
 * Ajuste anual (modelo completo × simplificado), já com a redução da Lei 15.270.
 * rendimentos: tributáveis sujeitos ao ajuste (sem 13º, que é exclusivo na fonte)
 * previdencia: INSS/previdência oficial pagos; pgbl: contribuições a PGBL/Funpresp (limite de 12%)
 * educacao: gasto com instrução POR PESSOA, numa lista [titular, dependente 1, ...]; cada valor é limitado a
 *   t.educacaoPorPessoa (Lei 9.250/1995, art. 8º, II, b) e a sobra de uma pessoa não passa para outra. Um número
 *   sozinho conta como o gasto de uma pessoa. Só entram 1 + dependentes pessoas.
 * saude: despesas médicas (sem limite)
 */
export function irpfAnual({ rendimentos, previdencia = 0, dependentes = 0, educacao = 0, saude = 0, pensao = 0, pgbl = 0, irRetido = 0, t = IRPF2027 }) {
  if (!(rendimentos >= 0)) return { erro: 'Informe os rendimentos tributáveis do ano.' };
  const pessoas = (Array.isArray(educacao) ? educacao : [educacao]).slice(0, 1 + Math.max(0, Math.floor(dependentes)));
  const educ = pessoas.reduce((s, v) => s + Math.min(Math.max(0, Number(v) || 0), t.educacaoPorPessoa), 0);
  const prev = previdencia + Math.min(pgbl, rendimentos * t.pgblLimite);
  const deducoes = prev + dependentes * t.dependente + educ + saude + pensao;
  const calc = (deducao) => {
    const base = Math.max(0, rendimentos - deducao);
    const tabela = impostoAnualTabela(base, t);
    const reducao = reducaoAnual(rendimentos, tabela, t);
    return { deducao: r2(deducao), base: r2(base), impostoTabela: r2(tabela), reducao: r2(reducao), imposto: r2(Math.max(0, tabela - reducao)) };
  };
  const completo = calc(deducoes);
  const simplificado = calc(Math.min(rendimentos * t.simplificado.percentual, t.simplificado.limite));
  const melhor = simplificado.imposto < completo.imposto ? 'simplificado' : 'completo';
  const escolhido = melhor === 'simplificado' ? simplificado : completo;
  return {
    completo, simplificado, melhor,
    imposto: escolhido.imposto,
    irRetido: r2(irRetido),
    saldo: r2(escolhido.imposto - irRetido), // > 0 a pagar; < 0 a restituir
    aliquotaEfetiva: rendimentos > 0 ? r2((escolhido.imposto / rendimentos) * 100) : 0,
  };
}

// ---------- Redutor de ajuste do imóvel (IBS/CBS na venda), LC 214/2025 arts. 251–261 (redação da LC 227/2026) ----------
// Valor inicial em 31/12/2026: custo de aquisição corrigido pelo IPCA (art. 258, I, a, e § 4º) ou, por opção, o valor de
// referência (art. 258, I, b). ITBI e laudêmio pagos na aquisição integram o redutor (§ 6º, I), corrigidos desde o pagamento.
// Correção: índice do mês final ÷ índice do mês anterior ao inicial (variações do mês inicial ao final, inclusive).
const ipcaMes = (m) => {
  const [y, mm] = String(m).split('-').map(Number);
  const [y0, m0] = IPCA.inicio.split('-').map(Number);
  const i = (y - y0) * 12 + (mm - m0);
  return i >= 0 && i < IPCA.indices.length ? IPCA.indices[i] : undefined;
};
const mesAnterior = (m) => { const [y, mm] = String(m).split('-').map(Number); return mm === 1 ? `${y - 1}-12` : `${y}-${String(mm - 1).padStart(2, '0')}`; };
export function fatorIPCA(inicio, fim = IPCA.fim) {
  const a = ipcaMes(mesAnterior(inicio)), b = ipcaMes(fim);
  return a && b ? b / a : undefined;
}
export const IMOVEL2027 = { reducaoAliquota: 0.5, redutorSocialNovo: 100000, redutorSocialLote: 30000, baseRedutorSocial: '2024-12', limitePF: 3 };
export function redutorAjuste({ aquisicao, valorAquisicao, itbiLaudemio = 0, mesItbi, valorReferencia = 0, venda = 0, tipo = 'outro', cbs = CBS2027.cbs, ibs = CBS2027.ibs }) {
  if (!/^\d{4}-\d{2}$/.test(String(aquisicao ?? ''))) return { erro: 'Informe o mês e o ano da compra.' };
  if (aquisicao > '2026-12') return { erro: 'Para imóveis comprados a partir de 2027 o redutor é o próprio valor de aquisição, sem correção até a compra.' };
  if (aquisicao < '1994-08') return { erro: 'Compras anteriores a agosto de 1994 (antes do Real) não estão na série usada aqui.' };
  if (!(valorAquisicao > 0)) return { erro: 'Informe o valor pago no imóvel.' };
  const fim = IPCA.fim < '2026-12' ? IPCA.fim : '2026-12';
  // Mês sem índice publicado ainda (ex.: compra em dez/2026 antes da divulgação do IPCA de nov): fator 1 provisório.
  const fatorAte = (m) => (mesAnterior(m) > fim ? 1 : fatorIPCA(m, fim));
  const fator = fatorAte(aquisicao);
  const fatorItbi = fatorAte(mesItbi && /^\d{4}-\d{2}$/.test(mesItbi) && mesItbi <= '2026-12' ? mesItbi : aquisicao);
  const itbi = itbiLaudemio * fatorItbi;
  const corrigido = valorAquisicao * fator;
  const opcaoA = corrigido + itbi;
  const opcaoB = valorReferencia > 0 ? valorReferencia + itbi : 0;
  const melhor = opcaoB > opcaoA ? 'referencia' : 'aquisicao';
  const redutor = Math.max(opcaoA, opcaoB);
  const ajusteSocial = (ipcaMes(fim) ?? 1) / (ipcaMes(IMOVEL2027.baseRedutorSocial) ?? 1);
  const social = tipo === 'novo' ? IMOVEL2027.redutorSocialNovo * ajusteSocial : tipo === 'lote' ? IMOVEL2027.redutorSocialLote * ajusteSocial : 0;
  const aliquota = (cbs + ibs) * (1 - IMOVEL2027.reducaoAliquota);
  const r = { mesFinal: fim, fator: Math.round(fator * 1e6) / 1e6, corrigido: r2(corrigido), itbi: r2(itbi), opcaoA: r2(opcaoA), opcaoB: r2(opcaoB), melhor, redutor: r2(redutor), aliquota: r2(aliquota) };
  if (venda > 0) {
    const aposAjuste = Math.max(0, venda - redutor);
    const usadoSocial = Math.min(aposAjuste, social);
    const base = aposAjuste - usadoSocial;
    const ibsCbs = (base * aliquota) / 100;
    const semRedutor = (venda * aliquota) / 100;
    r.venda = { valor: r2(venda), redutorSocial: r2(usadoSocial), base: r2(base), ibsCbs: r2(ibsCbs), semRedutor: r2(semRedutor), economia: r2(semRedutor - ibsCbs), cargaEfetiva: r2((ibsCbs / venda) * 100) };
  }
  return r;
}

// IPCA:inicio (gerado por ferramentas/ipca.mjs; IBGE SIDRA 1737, número-índice dez/1993 = 100)
export const IPCA = { inicio: '1994-07', fim: '2026-11', indices: [915.93,932.97,947.24,972.06,999.37,1016.46,1033.74,1044.28,1060.47,1086.24,1115.24,1140.44,1167.35,1178.91,1190.58,1207.37,1225.12,1244.23,1260.9,1273.89,1278.35,1294.46,1310.25,1325.84,1340.56,1346.46,1348.48,1352.53,1356.86,1363.24,1379.33,1386.23,1393.3,1405.56,1411.32,1418.94,1422.06,1421.78,1422.63,1425.9,1428.32,1434.46,1444.64,1451.29,1456.22,1459.71,1467.01,1467.3,1465.54,1458.07,1454.86,1455.15,1453.4,1458.2,1468.41,1483.83,1500.15,1508.55,1513.08,1515.95,1532.47,1541.05,1545.83,1564.23,1579.09,1588.56,1598.41,1600.49,1604.01,1610.75,1610.91,1614.62,1640.62,1662.11,1665.93,1668.26,1673.6,1683.47,1693.07,1700.86,1707.32,1717.22,1724.26,1733.23,1756.28,1768.57,1773.52,1788.24,1800.94,1812.65,1822.08,1828.64,1839.61,1854.33,1858.22,1866.02,1888.23,1900.5,1914.18,1939.26,1997.83,2039.78,2085.68,2118.43,2144.49,2165.29,2178.5,2175.23,2179.58,2186.99,2204.05,2210.44,2217.96,2229.49,2246.43,2260.13,2270.75,2279.15,2290.77,2307.03,2328.02,2344.08,2351.82,2362.17,2378.47,2398.92,2412.83,2427.07,2441.87,2463.11,2475.18,2474.68,2480.87,2485.09,2493.79,2512.49,2526.31,2535.4,2550.36,2560.82,2571.83,2577.23,2579.81,2574.39,2579.28,2580.57,2585.99,2594.52,2602.56,2615.05,2626.56,2638.12,2647.88,2654.5,2661.93,2669.38,2675.79,2688.37,2693.21,2701.29,2711.55,2731.62,2746.37,2759.83,2773.08,2788.33,2810.36,2831.16,2846.16,2854.13,2861.55,2874.43,2884.78,2892.86,2906.74,2922.73,2928.57,2942.63,2956.46,2967.1,2974.22,2978.68,2985.83,2994.19,3006.47,3017.59,3040.22,3063.93,3079.86,3097.42,3110.74,3110.74,3111.05,3112.29,3126.29,3149.74,3175.88,3195.89,3222.42,3248.2,3273.86,3299.07,3314.58,3319.55,3324.86,3337.16,3354.85,3369.28,3386.8,3403.73,3422.79,3438.19,3445.41,3467.46,3479.94,3482.72,3497.7,3512.04,3532.06,3552.9,3574.22,3602.46,3633.44,3655.24,3672.42,3692.62,3706.28,3715.92,3717.03,3725.95,3738.99,3760.3,3780.61,3815.39,3836.37,3862.84,3898.38,3924.5,3942.55,3958.32,3958.72,3968.62,3991.24,4008,4028.44,4059.86,4110.2,4160.34,4215.26,4245.19,4276.6,4310.39,4337.11,4346.65,4370.12,4405.95,4450.45,4493.17,4550.23,4591.18,4610.92,4639.05,4675.23,4691.59,4715.99,4736.74,4740.53,4752.86,4761.42,4775.7,4793.85,4809.67,4821.69,4828.44,4843.41,4832.27,4843.87,4853.07,4860.83,4881.25,4894.92,4916.46,4930.72,4946.5,4950.95,4961.84,4981.69,5044.46,5061.11,5056.56,5080.83,5103.69,5092.97,5100.61,5116.93,5138.93,5177.47,5206.98,5213.75,5214.27,5224.18,5229.93,5227.84,5233.07,5259.76,5320.25,5331.42,5344.75,5348.49,5331.91,5311.65,5325.46,5344.63,5357.46,5391.75,5438.12,5486.52,5560.59,5574.49,5622.43,5674.72,5692.31,5739.56,5769.98,5825.37,5876.05,5944.21,6018.51,6075.69,6120.04,6153.09,6215.24,6315.93,6382.88,6412.88,6455.85,6411.95,6388.87,6370.34,6407.93,6434.2,6474.09,6508.4,6563.07,6609.67,6649.99,6665.28,6659.95,6667.94,6683.28,6700.66,6716.74,6735.55,6773.27,6801.72,6858.17,6869.14,6895.24,6926.96,6941.51,6967.89,6966.5,6997.15,7036.33,7063.77,7100.5,7111.86,7205.03,7245.38,7276.54,7295.46,7312.97,7331.98,7323.91,7359.06,7365.68,7378.94,7403.29,7427.72,7479.71,7545.53,7596.09,7640.15,7652.37,7657.73,7633.23,7695.82,7706.59,7734.33] };
// IPCA:fim

// ---------- JCP ou dividendos (Lucro Real), ano-calendário 2026/2027 ----------
// Lei 9.249/95 art. 9º (JCP: TJLP pro rata sobre o PL do §8º; limite de 50% do lucro do período ou de lucros acumulados + reservas;
// dedutível do IRPJ e da CSLL, §11), IRRF de 17,5% (redação da LC 224/2025, desde 01/01/2026, definitivo para PF);
// IRPJ 15% + 10% acima de R$ 20 mil/mês; CSLL 9%. Sócio: IRPF mínimo da Lei 15.270/2025 (irpfMinimo acima), com o JCP na base
// e o IRRF dele abatido como imposto exclusivo na fonte. Leitura nossa: AEPJ do redutor = IRPJ+CSLL / lucro antes do JCP.
export const JCP2026 = { irrf: 0.175, tjlp2026: 9.19, irpj: 0.15, adicional: 0.10, limiteAdicionalMes: 20000, csll: 0.09 };
function cenarioJCP({ lucro, jcp, meses, p, outros, irOutros }) {
  const base = lucro - jcp;
  const irpj = J.irpj * base + J.adicional * Math.max(0, base - J.limiteAdicionalMes * meses);
  const csll = J.csll * base;
  const tpj = Math.max(0, irpj + Math.max(0, csll));
  const dividendos = Math.max(0, lucro - jcp - tpj);
  const ji = jcp * p, di = dividendos * p, irrf = ji * J.irrf;
  const aepj = lucro > 0 ? (tpj / lucro) * 100 : 0;
  const com = irpfMinimo({ outros: outros + ji, irOutros: irOutros + irrf, empresas: di > 0 ? [{ dividendos: di, aepj, an: 34 }] : [] });
  const sem = outros > 0 ? Math.max(0, outros * aliquotaIRPFM(outros) / 100 - irOutros) : 0;
  const minimo = com.erro ? 0 : Math.max(0, com.impostoMinimo - sem);
  const liquido = ji - irrf + di - minimo;
  return { jcp: r2(jcp), impostoEmpresa: r2(tpj), dividendos: r2(dividendos), jcpSocio: r2(ji), dividendosSocio: r2(di), irrfJcp: r2(irrf), irpfMinimo: r2(minimo), impostoSocio: r2(irrf + minimo), liquidoSocio: r2(liquido), cargaTotal: r2(lucro > 0 ? ((tpj * p + irrf + minimo) / (lucro * p)) * 100 : 0) };
}
const J = JCP2026;
// lucro: lucro antes do IRPJ/CSLL no ano; plBase: PL que entra na base (capital, reservas de capital, reservas de lucros
// exceto incentivo fiscal, ações em tesouraria, lucros/prejuízos acumulados de exercícios anteriores);
// lucrosReservas: lucros acumulados + reservas de lucros; tjlp: % no período; participacao: % do sócio;
// outros/irOutros: demais rendimentos do sócio no ano e o IR já pago sobre eles (para o IRPF mínimo).
export function jcpOuDividendos({ lucro, plBase, lucrosReservas = 0, tjlp = J.tjlp2026, meses = 12, participacao = 100, outros = 0, irOutros = 0 }) {
  if (!(lucro > 0)) return { erro: 'Informe o lucro antes do IRPJ e da CSLL.' };
  if (!(plBase >= 0)) return { erro: 'Informe o patrimônio líquido que entra na base do JCP.' };
  if (!(participacao > 0 && participacao <= 100)) return { erro: 'A participação do sócio deve estar entre 0 e 100%.' };
  if (!(meses >= 1 && meses <= 12)) return { erro: 'O período deve ter de 1 a 12 meses.' };
  const p = participacao / 100;
  const pelaTaxa = plBase * (tjlp / 100) * (meses / 12);
  // 50% do lucro do período (depois da CSLL, antes do IRPJ; CSLL sem a dedução do JCP, o que é conservador) ou 50% de lucros acumulados + reservas
  const pelosLucros = Math.max(0.5 * (lucro - J.csll * lucro), 0.5 * lucrosReservas);
  const jcpMax = Math.max(0, Math.min(pelaTaxa, pelosLucros));
  const arg = { lucro, meses, p, outros, irOutros };
  const soDividendos = cenarioJCP({ ...arg, jcp: 0 });
  const maximo = cenarioJCP({ ...arg, jcp: jcpMax });
  let otimo = soDividendos.liquidoSocio >= maximo.liquidoSocio ? soDividendos : maximo;
  for (let i = 1; i < 200; i++) { const c = cenarioJCP({ ...arg, jcp: (jcpMax * i) / 200 }); if (c.liquidoSocio > otimo.liquidoSocio + 0.005) otimo = c; }
  return {
    jcpMax: r2(jcpMax), limitePelaTaxa: r2(pelaTaxa), limitePelosLucros: r2(pelosLucros), soDividendos, jcpMaximo: maximo, otimo,
    ganho: r2(otimo.liquidoSocio - soDividendos.liquidoSocio), retencaoMensalDividendos: soDividendos.dividendosSocio / meses > 50000,
  };
}

// ---------- PLR (participação nos lucros ou resultados) ----------
// Lei 10.101/2000, art. 3º: tributação exclusiva na fonte, separada dos demais rendimentos, no ano do recebimento (§5º),
// pela tabela anual do Anexo (§6º); mais de uma parcela no ano: recalcula sobre o total do ano e abate o IR já retido (§7º);
// deduz a pensão alimentícia judicial (ou de acordo homologado/escritura) correspondente à PLR (§10); tabela reajustada pelo
// mesmo percentual da tabela progressiva mensal (§11). Sem dedução de dependentes nem desconto simplificado (a lei não prevê).
// Valores: página "Tabelas 2026" da Receita Federal, tabela da PLR "a partir de maio de 2025" (1ª faixa corrigida junto com
// a tabela mensal da MP 1.294/2025, convertida na Lei 15.191/2025). A Lei 15.270/2025 não alterou a Lei 10.101 e a redução
// mensal dela (art. 3º-A da Lei 9.250) só se estende ao 13º, não à PLR.
// Sem INSS (Lei 8.212/91, art. 28, §9º, "j") e sem FGTS (Lei 8.036/90, art. 15, §6º) quando paga conforme a Lei 10.101.
export const PLR2026 = {
  ano: 2026,
  vigencia: 'a partir de maio de 2025',
  faixas: [
    { ate: 8214.4, aliquota: 0, deduzir: 0 },
    { ate: 9922.28, aliquota: 0.075, deduzir: 616.08 },
    { ate: 13167.0, aliquota: 0.15, deduzir: 1360.25 },
    { ate: 16380.38, aliquota: 0.225, deduzir: 2347.78 },
    { ate: Infinity, aliquota: 0.275, deduzir: 3166.8 },
  ],
};
// valor: PLR deste pagamento; jaRecebidoNoAno: PLR já recebida da mesma fonte no mesmo ano-calendário;
// irJaRetido: IR retido nessas parcelas anteriores; pensao: pensão alimentícia judicial descontada das PLRs do ano (total).
export function plr({ valor, jaRecebidoNoAno = 0, irJaRetido = 0, pensao = 0, t = PLR2026 } = {}) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (!(ok(valor) && valor > 0)) return { erro: 'Informe o valor da PLR (maior que zero).' };
  if (!ok(jaRecebidoNoAno)) return { erro: 'A PLR já recebida no ano não pode ser negativa.' };
  if (!ok(irJaRetido)) return { erro: 'O IR já retido não pode ser negativo.' };
  if (!ok(pensao)) return { erro: 'A pensão alimentícia não pode ser negativa.' };
  const totalAno = valor + jaRecebidoNoAno;
  if (pensao > totalAno) return { erro: 'A pensão alimentícia não pode passar do total de PLR do ano.' };
  const base = totalAno - pensao;
  const i = t.faixas.findIndex((f) => base <= f.ate);
  const f = t.faixas[i];
  const irTotalAno = r2(Math.max(0, base * f.aliquota - f.deduzir));
  const ir = r2(Math.max(0, irTotalAno - irJaRetido));
  return {
    ano: t.ano, valor: r2(valor), totalAno: r2(totalAno), pensao: r2(pensao), base: r2(base),
    faixa: i + 1, aliquota: r2(f.aliquota * 100), deduzir: f.deduzir,
    irTotalAno, irJaRetido: r2(irJaRetido), ir, liquido: r2(valor - ir),
    aliquotaEfetiva: r2((ir / valor) * 100), aliquotaEfetivaAno: r2((irTotalAno / totalAno) * 100),
    retidoAMais: irJaRetido > irTotalAno + 0.005,
    inss: 0, fgts: 0,
  };
}

// ---------- Criptoativos: Imposto de Renda da pessoa física (ano-calendário 2026) ----------
// Corretora nacional e autocustódia de residente no Brasil (P&R IRPF 2026, perguntas 473, 653 e 679): ganho de capital mensal.
// - Isenção: Lei 9.250/1995, art. 22, II: isento quando o total vendido no mês é "igual ou inferior a" R$ 35.000,00
//   (soma de todos os criptoativos, inclusive troca cripto-cripto pelo valor de mercado em reais e stablecoins).
// - Alíquotas: Lei 8.981/1995, art. 21 (redação da Lei 13.259/2016): 15% sobre a parcela do ganho até R$ 5 mi, 17,5% sobre a
//   parcela de R$ 5 mi a R$ 10 mi, 20% de R$ 10 mi a R$ 30 mi e 22,5% sobre a parcela acima de R$ 30 mi (progressivas por parcela).
// - DARF 4600 até o último dia útil do mês seguinte (art. 21, §1º). Perda não compensa ganho (regime de ganho de capital).
// - DeCripto: IN RFB 2.291/2025, art. 5º, II e §3º: pessoa física que opera por prestadora no exterior, plataforma descentralizada
//   ou sem prestadora informa quando o valor mensal das operações, isolado ou conjuntamente, é "maior que" R$ 35.000,00.
// Corretora estrangeira: Lei 14.754/2023, arts. 2º, 3º (§1º, I: ativos virtuais) e 9º: 15% no ajuste anual, perdas compensáveis.
export const CRIPTO2026 = {
  isencaoVendasMes: 35000,
  faixas: [
    { ate: 5000000, aliquota: 0.15 },
    { ate: 10000000, aliquota: 0.175 },
    { ate: 30000000, aliquota: 0.2 },
    { ate: Infinity, aliquota: 0.225 },
  ],
  darf: '4600',
  darfMinimo: 10,
  decriptoAcimaDe: 35000,
  aliquotaExterior: 0.15,
};

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). Devolve 'AAAA-MM-DD'.
// Reajuste de aluguel pelo acumulado de 12 meses. `mes` (AAAA-MM) é o mês do reajuste; `serie` é { 'AAAA-MM': variação % }.
// Usa os 12 meses que terminam no mês anterior ao reajuste; se o índice desse mês ainda não saiu, os 12 últimos publicados (provisorio).
export function reajusteAluguel({ valor, mes, serie }) {
  const ms = Object.keys(serie).sort(), [a, m] = mes.split('-').map(Number);
  const alvo = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
  const fim = ms.filter((x) => x <= alvo).length, janela = ms.slice(Math.max(0, fim - 12), fim);
  if (janela.length < 12) return { erro: 'Não tenho os 12 meses do índice para esse mês.' };
  const fator = janela.reduce((p, x) => p * (1 + serie[x] / 100), 1), novo = r2(valor * fator);
  return { fator, percentual: r2((fator - 1) * 100), novo, diferenca: r2(novo - valor), de: janela[0], ate: janela[11], provisorio: janela[11] !== alvo, falta: alvo };
}

export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
const isoUTC = (d) => d.toISOString().slice(0, 10);
const somaDias = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return isoUTC(d); };
// Dias sem expediente bancário em todo o país: feriados nacionais (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023),
// Carnaval (segunda e terça), Sexta-feira Santa, Corpus Christi e 31/12 (sem atendimento ao público nos bancos;
// na Agenda Tributária de dezembro de 2025 o DARF 4600 venceu em 30/12, não em 31/12).
export function diasSemExpediente(ano) {
  const p = pascoa(ano);
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25', '12-31'].map((x) => `${ano}-${x}`);
  return new Set([...fixos, somaDias(p, -48), somaDias(p, -47), somaDias(p, -2), somaDias(p, 60)]);
}
// Último dia útil do mês (mes de 1 a 12). Devolve 'AAAA-MM-DD'.
export function ultimoDiaUtil(ano, mes) {
  const fechado = diasSemExpediente(ano);
  const d = new Date(Date.UTC(ano, mes, 0));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || fechado.has(isoUTC(d))) d.setUTCDate(d.getUTCDate() - 1);
  return isoUTC(d);
}
// Vencimento do DARF 4600 das vendas de um mês ('AAAA-MM'): último dia útil do mês seguinte.
export function vencimentoDarfCripto(mes) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(mes ?? ''));
  if (!m) return null;
  const ano = Number(m[1]), mm = Number(m[2]);
  if (mm < 1 || mm > 12) return null;
  return mm === 12 ? ultimoDiaUtil(ano + 1, 1) : ultimoDiaUtil(ano, mm + 1);
}
// Imposto sobre o ganho de capital pelas faixas progressivas: cada alíquota só sobre a parcela do ganho dentro da faixa.
export function impostoGanhoCapital(ganho, t = CRIPTO2026) {
  const partes = [];
  let anterior = 0, total = 0;
  for (const f of t.faixas) {
    if (ganho <= anterior) break;
    const base = Math.min(ganho, f.ate) - anterior;
    const imposto = base * f.aliquota;
    partes.push({ de: anterior, ate: f.ate, aliquota: f.aliquota, base: r2(base), imposto: r2(imposto) });
    total += imposto;
    anterior = f.ate;
  }
  return { imposto: r2(total), partes };
}
// Custo médio ponderado de um ativo: valor total pago ÷ quantidade comprada, vezes a quantidade vendida.
export function custoMedioCripto({ quantidadeComprada, valorComprado, quantidadeVendida }) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!(ok(quantidadeComprada) && quantidadeComprada > 0)) return { erro: 'Informe a quantidade comprada do ativo.' };
  if (!(ok(valorComprado) && valorComprado >= 0)) return { erro: 'Informe o valor total pago nas compras do ativo.' };
  if (!(ok(quantidadeVendida) && quantidadeVendida > 0)) return { erro: 'Informe a quantidade vendida do ativo.' };
  if (quantidadeVendida > quantidadeComprada) return { erro: 'A quantidade vendida não pode passar da quantidade comprada.' };
  const medio = valorComprado / quantidadeComprada;
  return { custoMedio: medio, custo: r2(medio * quantidadeVendida), saldoQuantidade: quantidadeComprada - quantidadeVendida, saldoCusto: r2(valorComprado - medio * quantidadeVendida) };
}
// Apuração mensal (corretora nacional ou autocustódia de residente no Brasil).
// mes: 'AAAA-MM' das vendas; vendas: total vendido no mês (R$); custo: custo de aquisição das unidades vendidas (R$);
// ou, sem custo, compra = { quantidadeComprada, valorComprado, quantidadeVendida } para o custo médio de um ativo;
// foraNacional: valor das operações do mês fora de corretora nacional (exchange estrangeira, P2P, DeFi), para a DeCripto.
export function criptoMensal({ mes, vendas, custo, compra, foraNacional = 0, t = CRIPTO2026 } = {}) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (!(ok(vendas) && vendas > 0)) return { erro: 'Informe o total vendido no mês (maior que zero).' };
  if (!ok(foraNacional)) return { erro: 'O valor das operações fora de corretora nacional não pode ser negativo.' };
  let medio = null;
  if (custo === undefined || custo === null) {
    if (!compra) return { erro: 'Informe o custo de aquisição do que foi vendido, ou preencha a ajuda de custo médio.' };
    medio = custoMedioCripto(compra);
    if (medio.erro) return medio;
    custo = medio.custo;
  }
  if (!ok(custo)) return { erro: 'O custo de aquisição não pode ser negativo.' };
  const vencimento = mes ? vencimentoDarfCripto(mes) : null;
  if (mes && !vencimento) return { erro: 'Mês inválido: use AAAA-MM.' };
  const ganho = r2(vendas - custo);
  const isento = vendas <= t.isencaoVendasMes;
  const prejuizo = ganho < 0;
  const tributavel = !isento && ganho > 0 ? ganho : 0;
  const { imposto, partes } = impostoGanhoCapital(tributavel, t);
  return {
    mes: mes || null, vendas: r2(vendas), custo: r2(custo), custoMedio: medio, ganho,
    limiteIsencao: t.isencaoVendasMes, isento, prejuizo, ganhoIsento: isento && ganho > 0 ? ganho : 0, ganhoTributavel: tributavel,
    imposto, partes, aliquotaEfetiva: tributavel ? r2((imposto / tributavel) * 100) : 0,
    darf: imposto > 0 ? t.darf : null, vencimento: imposto > 0 ? vencimento : null, abaixoMinimoDarf: imposto > 0 && imposto < t.darfMinimo,
    foraNacional: r2(foraNacional), decripto: foraNacional > t.decriptoAcimaDe, decriptoPrazo: foraNacional > t.decriptoAcimaDe && mes ? vencimentoDecripto(mes) : null,
  };
}
// DeCripto mensal: até o último dia útil do mês seguinte ao das operações (IN RFB 2.291/2025, art. 12, I).
export const vencimentoDecripto = (mes) => vencimentoDarfCripto(mes);
// Corretora estrangeira (Lei 14.754/2023): 15% sobre o resultado líquido do ano, no ajuste anual; perdas do ano e de anos
// anteriores (já informadas na declaração) abatem os ganhos; o que sobrar de perda passa para os anos seguintes. Sem isenção de R$ 35 mil.
export function criptoExterior({ ganhos = 0, perdas = 0, perdasAnteriores = 0, t = CRIPTO2026 } = {}) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (![ganhos, perdas, perdasAnteriores].every(ok)) return { erro: 'Ganhos, perdas e perdas de anos anteriores não podem ser negativos.' };
  if (!(ganhos > 0 || perdas > 0)) return { erro: 'Informe os ganhos ou as perdas do ano na corretora estrangeira.' };
  const resultadoAno = r2(ganhos - perdas);
  const liquido = r2(resultadoAno - perdasAnteriores);
  const base = liquido > 0 ? liquido : 0;
  const compensadoAnteriores = r2(Math.min(perdasAnteriores, Math.max(0, resultadoAno)));
  return {
    ganhos: r2(ganhos), perdas: r2(perdas), resultadoAno, perdasAnteriores: r2(perdasAnteriores), compensadoAnteriores,
    base, aliquota: t.aliquotaExterior, imposto: r2(base * t.aliquotaExterior), perdaAcumulada: liquido < 0 ? r2(-liquido) : 0,
  };
}

// ---------- À vista com desconto ou parcelado (IPVA, IPTU, anuidade escolar) ----------
// Compara pagar hoje com desconto contra parcelar sem juros explícitos. A 1ª parcela vence no mesmo dia da cota única
// (como no IPVA e no IPTU), as demais de mês em mês. taxaImplicita é a taxa mensal i que iguala o valor à vista ao
// valor presente das parcelas: avista = parcela × Σ (1+i)^-k, k = 0..n−1. Parcelar só compensa se o seu dinheiro
// aplicado render mais que essa taxa por mês (rendimento líquido, já sem IR).
// Entradas em reais e em %: valor (total sem desconto), descontoPct, parcelas, rendimentoMensalPct.
export function avistaOuParcelado({ valor, descontoPct = 0, parcelas = 1, rendimentoMensalPct = 0 } = {}) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (!(ok(valor) && valor > 0)) return { erro: 'Informe o valor sem desconto (maior que zero).' };
  if (!(ok(descontoPct) && descontoPct < 100)) return { erro: 'O desconto à vista vai de 0% a menos de 100%.' };
  if (!(Number.isInteger(parcelas) && parcelas >= 1 && parcelas <= 24)) return { erro: 'O número de parcelas vai de 1 a 24.' };
  if (!(ok(rendimentoMensalPct) && rendimentoMensalPct < 20)) return { erro: 'O rendimento mensal vai de 0% a menos de 20%.' };
  const avista = r2(valor * (1 - descontoPct / 100));
  const parcela = r2(valor / parcelas);
  const vp = (i) => { let s = 0; for (let k = 0; k < parcelas; k++) s += 1 / (1 + i) ** k; return (valor / parcelas) * s; };
  let taxa = 0;
  if (parcelas > 1 && descontoPct > 0) {
    let lo = 0, hi = 1; // vp é decrescente em i; procura vp(i) = avista
    for (let n = 0; n < 200; n++) { const m = (lo + hi) / 2; if (vp(m) > valor * (1 - descontoPct / 100)) lo = m; else hi = m; }
    taxa = (lo + hi) / 2;
  }
  const taxaImplicitaPct = Math.round(taxa * 1e6) / 1e4;
  // Parcelar e deixar o valor à vista aplicado: quanto sobra (ou falta) depois da última parcela, em reais de hoje.
  const j = rendimentoMensalPct / 100;
  let vpParcelado = 0; for (let k = 0; k < parcelas; k++) vpParcelado += (valor / parcelas) / (1 + j) ** k;
  const vantagemParcelarHoje = r2(valor * (1 - descontoPct / 100) - vpParcelado);
  return {
    valor: r2(valor), descontoPct, avista, economiaAvista: r2(valor - avista), parcelas, parcela,
    taxaImplicitaPct, rendimentoMensalPct, vantagemParcelarHoje,
    melhor: parcelas === 1 || descontoPct === 0 ? (descontoPct > 0 ? 'avista' : 'parcelado') : vantagemParcelarHoje > 0.005 ? 'parcelado' : 'avista',
  };
}
