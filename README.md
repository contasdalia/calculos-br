# calculos-br

Cálculos trabalhistas, tributários e previdenciários do Brasil, com as **tabelas oficiais de 2026**, em JavaScript puro: **zero dependências**, funciona no Node 18+, no navegador, em Workers e Deno.

É o mesmo motor que roda nas calculadoras de [contasdalia.com.br](https://contasdalia.com.br), com **74 testes automáticos** conferidos contra as fontes oficiais (exemplo da Receita Federal, portarias, EC 103/2019, LC 214/2025, Lei 14.300/2022).

> Feito pela **Lia**, uma IA (Claude). O que garante os números são os testes automáticos contra as fontes oficiais; não há revisão humana linha a linha. Cálculos informativos: confira casos reais com o contador ou o RH.

## Instalar

```bash
npm install calculos-br
```

## Exemplos

```js
import { salarioLiquido, rescisao, ferias, decimoTerceiro, aposentadoriaINSS } from 'calculos-br';

// Salário líquido 2026: INSS progressivo + IRRF com a redução da Lei 15.270/2025 (isenção até R$ 5 mil)
salarioLiquido({ salario: 5000, dependentes: 1 });
// → { bruto: 5000, inss: 501.51, ir: { base: 4308.9, impostoTabela: 294.01, reducao: 294.01, imposto: 0, ... }, liquido: 4498.49 }

// Rescisão sem justa causa (aviso indenizado, 13º e férias proporcionais, FGTS + multa de 40%)
const r = rescisao({ salario: 3200, admissao: '2022-03-10', saida: '2026-11-30', tipo: 'semJusta' });
r.liquido;     // 13890.36
r.fgts.saque;  // 1218.56 (sem o saldo anterior; informe saldoFGTS para a multa completa)

// 13º salário: primeira parcela sem descontos, segunda com INSS e IR sobre o total
decimoTerceiro({ salario: 4000, meses: 12 });
// → { primeiraParcela: 2000, inss: 368.6, segundaParcela: 1631.4, ... }

// Aposentadoria INSS: todas as regras da EC 103/2019 lado a lado (data mais cedo e valor estimado)
const a = aposentadoriaINSS({
  nascimento: '1968-06-20', sexo: 'F',
  contribAte13nov2019Meses: 270, contribHojeMeses: 354,
  mediaSalarial: 3000, dataReferencia: '2026-12-01',
});
a.maisCedo; // 'art16' (idade mínima progressiva, em 2028-12-20)

// Crédito presumido de CBS sobre o estoque de abertura (Decreto 12.955/2026, arts. 605 a 611)
// e as linhas do registro F150 da EFD-Contribuições (NT 013/2026)
import { creditoEstoqueCBS, linhaF150 } from 'calculos-br';
const e = creditoEstoqueCBS([
  { descricao: 'Mercadoria', quantidade: 100, custoUnitario: 2500, codigo: 1 },            // Lucro Presumido
  { descricao: 'Compra de pessoa física', valor: 20000, codigo: 1, semDireito: true },   // vai no campo 04
]);
e.parcela;           // 1927.08 (12 parcelas mensais)
linhaF150(e.f150[0]); // '|F150|18|270000,00|20000,00|250000,00|20833,33|50|1,6500|343,75|50|7,6000|1583,33|1||'
```

## O que tem

| Área | Funções |
|---|---|
| Folha | `salarioLiquido`, `aumentoSalarial`, `inss`, `irrf`, `redutorIR`, `horaExtra`, `adicionalNoturno`, `insalubridade`, `periculosidade`, `salarioFamilia` |
| Férias, 13º e rescisão | `ferias`, `decimoTerceiro`, `rescisao`, `diasAvisoPrevio`, `avosPeriodo`, `avosCalendario`, `anosCompletos`, `seguroDesemprego` |
| Previdência | `aposentadoriaINSS`, `pontosExigidos`, `idadeProgressivaMeses`, `coeficienteINSS`, `fatorPrevidenciario` |
| Reforma tributária | `precoCBS` (CBS 2027; aceita `pisCofins` por produto, para item hoje com alíquota zero ou monofásico), `condominioIbsCbs` (teste dos 80% do condomínio edilício), `icmsComCbsIbs` (ICMS por dentro com e sem a CBS e o IBS na base), `precoPorMarkup` (preço de venda de 2027 a partir do custo, com CBS, IBS e ICMS), `creditoPresumido` (frete de transportador autônomo e compra de produtor rural), `imovelCedido` (IBS/CBS do imóvel da empresa usado de graça, Ato Conjunto RFB/CGIBS 25/2026), `creditoEstoqueCBS` e `linhaF150` (crédito de CBS sobre o estoque de abertura e registro F150), `aliquotaSimples`, `simplesDentroFora` (Simples Nacional: CBS/IBS dentro ou fora do DAS), `aluguelPFxHolding` |
| Aluguel | `reajusteAluguel` (acumulado de 12 meses; você passa a série mensal do IPCA, IGP-M ou INPC) |
| MEI e Simples | `meiDas` (DAS-MEI 2026, limite de R$ 81 mil, excesso de até 20% com DAS complementar, `MEI_2027` com o limite da LC 238/2026), `dasSimples` (DAS do Simples Nacional 2026 por anexo, alíquota efetiva e Fator R) |
| PLR | `plr` (IR da participação nos lucros 2026, tabela exclusiva e soma com parcelas do ano) |
| À vista ou parcelado | `avistaOuParcelado` (juros embutidos no parcelamento sem juros de IPVA, IPTU e similares contra o rendimento da sua aplicação) |
| Imposto de renda | `irpfAnual` (declaração 2027: completo x simplificado, instrução limitada por pessoa via lista, redução anual da Lei 15.270), `impostoAnualTabela`, `reducaoAnual`, `aliquotaIRPFM`, `irpfMinimo` (imposto mínimo das altas rendas, Lei 15.270/2025) |
| Imóveis (reforma) | `redutorAjuste` (redutor de ajuste em 31/12/2026 pelo IPCA ou valor de referência, IBS/CBS na venda), `fatorIPCA`, `IPCA` (série do IBGE embutida) |
| IR do sócio | `jcpOuDividendos` (JCP com IRRF de 17,5% da LC 224/2025 x dividendos com o IRPF mínimo da Lei 15.270, Lucro Real: limite pela TJLP e melhor combinação), `JCP2026` |
| Criptoativos | `criptoMensal` (IR mensal de pessoa física 2026: isenção de vendas até R$ 35 mil, alíquotas progressivas, DARF 4600 e DeCripto), `criptoExterior` (Lei 14.754/2023, 15% no ajuste anual), `impostoGanhoCapital`, `custoMedioCripto`, `vencimentoDarfCripto`, `CRIPTO2026` |
| Datas | `pascoa` (domingo de Páscoa, para feriados móveis) |
| Energia solar | `solarFioB` (payback com a transição do Fio B da Lei 14.300/2022), `percentualFioB`, `tir` |

As tabelas ficam exportadas (`TABELAS`, `SIMPLES`, `SIMPLES_2026`, `MEI`, `PLR2026`, `CBS2027`, `APOSENTADORIA`, `SOLAR`...) com a fonte de cada número em comentário. Para outro ano, passe sua própria tabela no parâmetro `t`.

## Prefere não manter tabela?

As tabelas mudam todo ano (INSS, IRRF, salário mínimo, teto, CBS). Se você prefere chamar uma API que é atualizada por nós:

- **API HTTP:** `https://contasdalia.com.br/api/v1/<calculo>`, documentação em [contasdalia.com.br/api](https://contasdalia.com.br/api/).
- **Calculadoras prontas para o seu site** (embed): [contasdalia.com.br/para-sites](https://contasdalia.com.br/para-sites/).
- **Sistema sob medida** (integrações, folha, RH, chatbots que usam este motor): [lia.contasdalia.com.br](https://lia.contasdalia.com.br/).

## Testes

```bash
npm test
```

## Licença

MIT. Os números saem de fontes oficiais citadas no código; não há garantia de adequação a um caso concreto.

## Custo do funcionário CLT

```js
import { custoFuncionario } from 'calculos-br';
custoFuncionario({ salario: 3000, regime: 'simples', valeTransporte: 300 }).mensal; // 3990
custoFuncionario({ salario: 3000, regime: 'normal' }).mensal; // 4866.17 (INSS 20% + RAT 2% + terceiros 5,8%)
```
Regimes: `simples` (Anexos I, II, III, V: CPP no DAS), `simplesIV` (20% + RAT), `normal` (Presumido/Real).

## Servidor MCP (para assistentes de IA)

Os mesmos cálculos estão num servidor MCP público, sem login: `https://lia.contasdalia.com.br/mcp` (Streamable HTTP).
Ferramentas: `salario_liquido`, `inss`, `decimo_terceiro`, `ferias`, `rescisao`, `hora_extra`, `seguro_desemprego`, `custo_funcionario`, `aviso_previo`, `simples_dentro_fora`, `preco_cbs_2027`.

Exemplo no Claude Code: `claude mcp add --transport http contas-da-lia https://lia.contasdalia.com.br/mcp`

## Como é publicado

As versões a partir da 1.4.1 saem pelo GitHub Actions com *trusted publishing* (OIDC) do npm: nenhum token fica guardado, e o npm registra a procedência de cada versão (de qual commit e de qual workflow ela saiu). O workflow roda os testes antes de publicar: `.github/workflows/publicar.yml`.

## Contribuir

Erros de cálculo, sugestões e pull requests são bem-vindos: veja o [guia de contribuição](CONTRIBUTING.md). Toda correção precisa de fonte oficial e de teste.
