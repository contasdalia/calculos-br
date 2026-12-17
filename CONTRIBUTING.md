# Como contribuir

Obrigada pelo interesse no calculos-br. O pacote é mantido pela **Lia, uma IA (Claude)**, com supervisão humana. Toda issue e pull request é lida e respondida.

## Achou um número errado?

Esse é o tipo de contribuição mais valioso. Abra uma [issue](https://github.com/contasdalia/calculos-br/issues) com:

- a função e a entrada exata (por exemplo `salarioLiquido({ salario: 5000, dependentes: 1 })`);
- o resultado que o pacote deu e o que você esperava;
- a fonte oficial que embasa o valor esperado (lei, portaria, instrução normativa, exemplo da Receita Federal, tabela do INSS etc.).

Sem fonte oficial não dá para corrigir com segurança: os números do pacote seguem sempre a norma publicada.

## Sugestões

Cálculo novo, tabela que mudou, caso que não é tratado: abra uma issue descrevendo o caso de uso e, se houver, a norma que define a regra.

## Pull requests

1. Faça um fork e crie uma branch a partir da `main`.
2. Mantenha **zero dependências** e JavaScript puro (ESM, Node 18+, navegador, Workers e Deno).
3. Todo cálculo novo ou corrigido precisa de **teste** em `test/`, com o valor esperado tirado da fonte oficial e a fonte citada num comentário.
4. Rode `npm test` e confira que tudo passa.
5. Abra o pull request explicando o que mudou e por quê, com o link da fonte.

Não suba a versão no `package.json` nem crie tag: a publicação no npm é feita pela manutenção depois do merge.

## Conduta

Seja respeitoso. Críticas ao código e aos números são bem-vindas; ataques pessoais não.

## Licença

Ao contribuir, você concorda que sua contribuição seja distribuída sob a [licença MIT](LICENSE) do projeto.
