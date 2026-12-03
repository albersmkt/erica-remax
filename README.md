# Elo — perfis digitais e NFC

Painel em português para administrar vários perfis, com páginas públicas responsivas. Inclui upload de foto, quatro temas, WhatsApp, Instagram, até 20 links adicionais reordenáveis, rascunho/publicação, link permanente, cópia de endereço e download de QR Code.

## Executar

Requer Node.js 24 (SQLite nativo).

```sh
npm ci --cache /workspace/.npm-cache
npm run build
npm start
```

Abra `/admin` e **configure a senha administrativa antes de expor a instalação à Internet**. A primeira pessoa a concluir a configuração cria o administrador. Não há senha padrão. O painel está em `/admin`; a página exclusiva da Erica está na raiz e os perfis adicionais ficam em `/p/nome-do-perfil`. Nenhum dado pessoal ou perfil é publicado automaticamente.

Desenvolvimento com atualização automática: em um terminal, `PORT=3001 npm start`; em outro, `npm run dev`. Vite encaminha `/api` para o backend. Testes: `npm test` (banco temporário isolado e testes HTTP reais).

## Persistência e hospedagem

- Dados e fotos: `data/elo.sqlite`, com arquivos auxiliares WAL. `DATA_DIR` permite selecionar um volume persistente. Nunca commitar esse diretório.
- Configure `PORT` (padrão 3000) e `COOKIE_SECURE=true` em produção com HTTPS. Termine TLS em um proxy reverso que preserve o cabeçalho Host.
- Uma instância Node com disco persistente é necessária; hospedagem somente estática não executa o backend. Para múltiplas instâncias, migrar a persistência para banco compartilhado.
- Faça backups consistentes via API de backup do SQLite ou pare o servidor antes de copiar o diretório inteiro. Valide restauração antes do uso comercial.
- A senha usa scrypt com salt; sessões HttpOnly/SameSite expiram em sete dias. Limite de tentativas de login por IP em memória; aplicar também limitação no proxy em produção. Não há recuperação de senha por e-mail nesta versão.
- O painel é exclusivo do proprietário do serviço. Não há contas individuais para clientes, pagamentos ou leitura de métricas de acesso nesta versão.

## NFC

Publique o site em **domínio definitivo com HTTPS** antes de distribuir os chaveiros. No NFC Tools ou aplicativo equivalente, grave uma entrada URL contendo `https://seu-dominio/p/endereco-do-perfil`. Publique o perfil e teste a leitura em um aparelho compatível. O site não grava etiquetas diretamente. O endereço do perfil não pode ser alterado depois da criação; foto, links, tema e nome podem mudar livremente. Mudar o domínio exige redirecionamento no domínio antigo ou nova gravação das etiquetas.

## Visual

React + Vite + Lucide; estilos próprios. Google Fonts é opcional, com fontes locais de fallback. Backend Node HTTP + SQLite, sem serviços externos obrigatórios.

## Site exclusivo da Erica

A raiz `/` agora abre a página pública dedicada à Erica Xavier Albers, em uma coluna compacta com azul, vermelho e branco, nome centralizado e cartões de links, WhatsApp `+55 13 99688-4845`, Instagram `ericaxavieralbers` e chamadas específicas para compra e venda. O painel anterior permanece em `/admin`, sem aparecer no percurso público.

As fotos originais estão em `src/assets/erica-retrato.png` e `src/assets/erica-chaves.png`. O retrato aparece no destaque principal e nos cartões; a foto com as chaves aparece no cartão de imóveis. O enquadramento e a transição para azul-marinho usam CSS, preservando os arquivos originais. O perfil publicado `erica-xavier-albers` permite acrescentar links à página inicial. Nome e contatos da página dedicada ficam em `src/Erica.jsx`.

Nenhum imóvel, preço, depoimento ou número de CRECI foi inventado. Antes da publicação comercial, completar os dados profissionais aplicáveis .

As fotos são importadas pelo Vite e incluídas no build com nomes versionados. Ao publicar, envie o conteúdo completo de `dist/`, incluindo `dist/assets/`. O cabeçalho usa o arquivo original `logotipo-novo-remax-branco.png`, com balão e proporções preservadas. Cada cartão usa uma foto diferente: entrada da casa, escritório e varanda.
