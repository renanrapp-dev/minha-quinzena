# Minha Quinzena (Diárias)

App pessoal para celular (PWA) para controlar quinzenas e diárias por empresa:
valor da diária por tipo de dia, extras/descontos, horário de trabalho, regra de
pagamento de cada empresa, confirmação de recebimento (inclusive parcial),
calendário, meta do mês, projeção da quinzena e um módulo CLT (escala 5x2 ou
2x2 de 12h, adicional noturno calculado pelo horário, holerite estimado com
INSS/IRRF, benefícios, FGTS e 13º).

- Página única em HTML + CSS + JS puro, sem dependências em runtime.
- Os dados ficam só no aparelho (localStorage). Faça backup pelo próprio app
  (Ajustes → Backup) de vez em quando.
- Funciona offline depois de instalado ("Adicionar à tela inicial").

## Estrutura

- `core.js` — regras puras (datas, feriados, pagamento, CLT, importação), testáveis.
- `app.js` — interface. `style.css` — visual. `index.tpl.html` — modelo da página.
- `font.b64` — fonte Manrope embutida (base64), usada pelo build.
- `index.html` — arquivo publicado, gerado pelo build. **Não edite à mão.**
- `manifest.webmanifest` / `sw.js` — instalação como app e uso offline.
- `core.test.js` — testes do núcleo. `e2e-*.js` — testes de interface (Playwright).

## Desenvolvimento

```sh
npm test        # testes do núcleo (node --test)
npm run build   # regenera o index.html a partir das fontes
npm run check   # sintaxe + testes
```

Depois de mexer em `app.js`, `core.js`, `style.css` ou `index.tpl.html`,
rode `npm run build` e suba o `index.html` junto. Ao publicar uma versão nova,
aumente a `VERSION` em `sw.js` para o celular pegar a atualização.

Os testes e2e precisam do Playwright instalado (`npm i -D playwright` e
`npx playwright install chromium`) e abrem o `index.html` local; as capturas
vão para `/tmp/diarias-shots`.

## Publicar

GitHub Pages, branch `main`, pasta raiz. No celular, abra o link e use
"Adicionar à tela inicial".

## Modo teste

O olhinho na tela inicial liga o **modo teste**: um ambiente zerado, só na memória, para demonstrar o app sem mostrar nem tocar nos dados reais. Uma faixa amarela "MODO TESTE" fica visível em todas as telas. Clicar no olhinho de novo (ou em Sair na faixa) volta aos dados reais; entrar outra vez começa zerado de novo. Nada do teste é gravado no aparelho e o backup fica desligado durante o teste.

## Arquivar empresa

Empresa que você não usa mais pode ser **arquivada** (Ajustes → empresa → Arquivar empresa): ela sai da lista de lançamento e dos chips, mas todo o histórico continua no calendário, nos pagamentos, no gráfico do mês e nos totais, com nome e cor. As arquivadas ficam recolhidas em Ajustes, onde dá para restaurar ou excluir de vez (aí sim apaga o histórico). O gráfico circular do mês é grande e interativo: toque numa fatia (área de toque generosa) ou num nome da legenda para a fatia crescer, o centro mostrar o valor da empresa e uma linha de detalhe trazer dias trabalhados e média por dia; tocar de novo ou no centro volta ao total.
