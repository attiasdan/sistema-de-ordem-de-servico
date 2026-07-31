# Sistema de Ordens de Serviço

Sistema web para **criar, gerir e editar ordens de serviço** no estilo orçamento, voltado para **oficinas de conserto de motores e rebobinagem**.

Permite cadastrar o cliente, o equipamento/motor a ser reparado, listar serviços e peças com valores, calcular totais com desconto, acompanhar o status de cada ordem e **gerar um PDF** da ordem de serviço para impressão ou entrega ao cliente.

---

## Funcionalidades

- **Cadastro de ordens de serviço** com numeração automática (ex.: `OS-0001`).
- **Dados do cliente**: nome, telefone/WhatsApp, CPF/CNPJ e endereço.
- **Dados do equipamento/motor**: tipo, fabricante, modelo, nº de série, potência (cv/kW), tensão (V), fases, rotação (RPM) e ano.
- **Campo de defeito relatado / diagnóstico**.
- **Serviços de reparo** e **peças/materiais** em linhas dinâmicas, com quantidade, valor unitário e total calculado automaticamente.
- **Desconto** e **total geral** calculados em tempo real.
- **Status da ordem**: Aberto, Em andamento, Aguardando peça, Concluído, Entregue e Cancelado.
- **Informações complementares**: data de entrada, previsão de entrega, garantia, técnico responsável e forma de pagamento.
- **Busca e filtro** por cliente, equipamento, fabricante ou número da OS, e por status.
- **Editar, duplicar e excluir** ordens de serviço.
- **Gerar PDF** da ordem de serviço (layout A4 pronto para impressão, com campo de assinaturas).
- **Exportar a base de dados para SQLite** (arquivo `.sqlite`).
- **Configurações da oficina**: nome, endereço, telefone, WhatsApp, CNPJ, e-mail e logo (aparecem no cabeçalho do PDF).

---

## Como executar

Não é necessário instalar nada nem ter acesso à internet. Basta abrir o arquivo `index.html` em um navegador moderno (Chrome, Edge, Firefox):

1. Dê dois cliques no arquivo `index.html` ou arraste-o para a janela do navegador.
2. Pronto — o sistema já está funcionando.

> Dica: para um acesso mais rápido, você pode criar um atalho para o arquivo `index.html` na área de trabalho.

---

## Como usar

### Criar uma ordem de serviço
1. Clique em **+ Nova Ordem de Serviço**.
2. Preencha os dados do cliente e do equipamento.
3. Descreva o **defeito relatado / diagnóstico**.
4. Adicione os **serviços** e as **peças** com seus valores (os totais são calculados automaticamente).
5. Preencha as informações da OS (datas, garantia, técnico, status e forma de pagamento).
6. Clique em **Salvar ordem de serviço** ou **Salvar e gerar PDF**.

### Gerar PDF
- Na listagem, clique no botão **🖨️** da ordem desejada (ou use **Salvar e gerar PDF** ao salvar).
- O sistema abre uma janela de impressão formatada em A4. No diálogo do navegador, escolha **Salvar como PDF** para baixar o arquivo, ou **Imprimir** para gerar em papel.
- O PDF inclui os dados da oficina, do cliente, do equipamento, os serviços/peças, totais, observações e campos de assinatura.

### Exportar para SQLite
- Na tela de listagem, clique em **⬇ Exportar SQLite**.
- O navegador baixa o arquivo `ordens-de-servico.sqlite`, que pode ser aberto em qualquer leitor de SQLite (DB Browser for SQLite, DBeaver, etc.).
- O arquivo contém as tabelas `oficina`, `ordem_servico`, `servico` e `peca`.

### Configurar a oficina
- Clique em **Configurações** no topo da página.
- Informe nome, endereço, telefone, WhatsApp, CNPJ, e-mail e o logo da oficina.
- Esses dados são usados no cabeçalho do PDF.

---

## Onde os dados ficam armazenados

Todas as ordens de serviço e as configurações ficam salvas **no navegador** (localStorage), associadas ao navegador e à pasta do sistema. Não há servidor nem banco de dados externo.

- **Backup**: use o botão **⬇ Exportar SQLite** para gerar uma cópia da base de dados.
- **Atenção**: se você limpar os dados de navegação ou abrir o sistema em outro navegador/computador, os dados não acompanham. Nesse caso, o arquivo SQLite exportado pode ser usado como referência.

---

## Estrutura do projeto

```
sistema-de-ordem-de-servico/
├── index.html              # Página principal (listagem, formulário e modais)
├── css/
│   └── style.css           # Estilos do sistema
├── js/
│   ├── app.js              # Lógica do sistema (CRUD, cálculos, PDF, SQLite)
│   └── sql-wasm-embed.js   # SQLite (WebAssembly) embutido em base64 — permite funcionar offline
└── vendor/
    └── sql-wasm.js         # Carregador da biblioteca sql.js (SQLite)
```

---

## Tecnologias

- **HTML + CSS + JavaScript** puro (sem frameworks).
- **sql.js** (SQLite compilado para WebAssembly) para a exportação da base de dados.
- **localStorage** para persistência dos dados no navegador.
- Geração de PDF via **impressão do navegador** ("Salvar como PDF").
