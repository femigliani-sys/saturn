# Saturn Esports — site, painel e checkout

Site responsivo em HTML/CSS/JavaScript puro, Node/Express, Supabase (Auth, Postgres e Storage) e checkout hospedado pelo Mercado Pago. Dados não confirmados continuam sem preço/estoque e o checkout vem **desligado**.

## Arquivos principais

- `index.html`, `styles.css`, `app.js`: site público e carrinho.
- `admin.html`, `admin.css`, `admin.js`: área da equipe com login Supabase, edição de jersey/imagens/preço/tamanhos/estoque, mapas, elenco, textos, redes e pedidos.
- `public-site.js`: carrega apenas conteúdo publicado do Supabase no site.
- `local-server.js`: servidor Express para testar localmente. Tokens privados ficam exclusivamente no servidor.
- `api/`: funções serverless do Vercel para health, bootstrap público do Supabase, criação do checkout e webhook Mercado Pago.
- `lib/checkout-api.js`: lógica comum das APIs, usada no Vercel e no servidor local.
- `runtime-config.js`: URL Supabase e chave pública (anon/publishable). Nunca coloque credenciais secretas neste arquivo.
- `supabase/schema.sql`: tabelas, RLS, bucket e dados iniciais.
- `.env.example`: modelo de variáveis privadas para o servidor. O `.env` real está ignorado pelo Git.

## Preparação local

Requisitos: Node.js 20+ e npm.

1. Crie um projeto no Supabase.
2. Execute o conteúdo de `supabase/schema.sql` no SQL Editor.
3. Para execução local, configure `SUPABASE_URL` e `SUPABASE_ANON_KEY` (anon/publishable pública) em `runtime-config.js` ou no `.env`. Em produção Vercel, a função `/api/public-config` lê essas duas variáveis do ambiente e as entrega ao navegador; somente a chave pública é exposta.
4. No Supabase Auth, mantenha cadastro público desativado e crie a conta da equipe pelo painel administrativo do Supabase. Habilite o papel de admin para o e-mail escolhido no SQL Editor:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where email = 'SEU_EMAIL_DE_ADMIN';
   ```

   Depois, saia/entre novamente na área de equipe para receber o papel no token. O painel verifica `app_metadata.role = admin`; as políticas RLS também bloqueiam gravações de outras contas.

5. Copie `.env.example` para `.env` e preencha `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_SITE_URL`, token de acesso e segredo do webhook do Mercado Pago. **Nunca** use a service-role key no navegador, no Git ou em `runtime-config.js`.
6. Instale e inicie:

   ```bash
   npm install
   npm start
   ```

   Abra `http://localhost:4173`. O login administrativo fica em `/admin.html`.

## Configurar Mercado Pago com segurança

1. Crie/valide a aplicação no Mercado Pago e use primeiro credenciais de teste.
2. Configure o webhook para `https://SEU_DOMINIO/api/mercadopago/webhook`, selecione notificações de pagamentos e coloque o segredo de assinatura em `MERCADOPAGO_WEBHOOK_SECRET`.
3. Defina `PUBLIC_SITE_URL` com a origem HTTPS pública do site, sem barra final.
4. Preencha e publique o preço, tamanhos e estoque pelo painel; valide o fluxo inteiro em sandbox.
5. O checkout é hospedado pelo Mercado Pago e recebe itens/tamanhos depois de validar o preço no banco. Ele usa assinatura no webhook e status de pedido atualizado do servidor.
6. **Só depois de confirmar logística/frete, condições de venda, privacidade/termos e credenciais de produção**, mude `MP_CHECKOUT_ENABLED=false` para `true` no ambiente do servidor e faça novo deploy. Não incluí valor de frete, prazo ou política comercial. Checkout permanece desabilitado por padrão.

O frontend verifica `/api/health`; o botão de checkout só habilita quando Supabase, Mercado Pago e `MP_CHECKOUT_ENABLED=true` estiverem configurados e existir preço ativo. Se algo faltar, não inicia pagamento.

## GitHub: configurar e enviar (inclui opção de force push)

O ZIP contém o diretório `.git`, já inicializado na branch `main`, e os arquivos preparados no staging. Como ainda não recebi a URL do seu repositório GitHub nem sua identidade de commit, configure esses dados antes do primeiro envio:

```bash
cd saturn-esports
# use o nome e o e-mail associados à sua conta GitHub
git config user.name "SEU NOME"
git config user.email "SEU_EMAIL_DO_GITHUB"
# substitua pelo endereço real do seu repositório
git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
git status
git commit -m "Initial commit - Saturn Esports"
```

Envio normal (recomendado se o repositório remoto estiver vazio):

```bash
git push -u origin main
```

Se quiser substituir o histórico/conteúdo remoto por esta cópia, faça force push. Isso pode apagar commits e arquivos que só existem no GitHub; confirme o repositório e faça backup antes:

```bash
git push --force -u origin main
```

Alternativa mais segura contra sobrescrever atualizações remotas feitas depois do último fetch:

```bash
git fetch origin
git push --force-with-lease -u origin main
```

Use force push apenas se realmente quiser substituir a branch remota. Não inclua `.env` ou credenciais privadas no Git; `.gitignore` já exclui `.env` e `node_modules`.

## Deploy na Vercel

O site agora é servido como arquivos estáticos na raiz do repositório; as rotas dinâmicas ficam em `api/` como Vercel Functions. `vercel.json` fixa o preset **Other** para evitar que a Vercel trate o site como a aplicação Express local e direcione arquivos de CSS/imagem para a página HTML. Não use `npm start` como Build Command na Vercel — é apenas para teste local.

1. Envie o commit atualizado ao GitHub e importe o repositório na Vercel.
2. Em **Project Settings → Build and Deployment**, escolha **Framework Preset: Other**. Deixe Build Command e Output Directory vazios (raiz do repositório). Root Directory deve apontar para a pasta que contém `index.html`, `api/` e `assets/`.
3. Em **Settings → Environment Variables**, configure `SUPABASE_URL` e `SUPABASE_ANON_KEY` (pode ser publishable/anon pública), além de `SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_SITE_URL` (domínio Vercel com HTTPS), `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` e `MP_CHECKOUT_ENABLED=false`. Marque pelo menos Preview e Production para o ambiente que está testando; a função `/api/public-config` usa as duas primeiras e nunca retorna a service-role key.
4. Em `runtime-config.js`, preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` com URL/chave pública do Supabase. Essa chave é destinada ao navegador; nunca coloque a service-role key nesse arquivo.
5. Faça Redeploy. Teste `/api/health`: os arquivos CSS/imagens são caminhos estáticos da raiz e as APIs devem responder sob `/api/...`.
6. No Mercado Pago, configure o webhook para `https://SEU_DOMINIO/api/mercadopago/webhook`. O checkout permanece desligado até confirmar preço, logística/frete e condições comerciais.

Para desenvolvimento local, `npm start` usa `local-server.js` e serve a mesma raiz estática mais as APIs.

## Atualização de conteúdo

No painel `/admin.html`, altere jersey, imagens, preço, tamanhos, estoque, jogadores, redes e textos. Uploads vão ao bucket público `saturn-assets` (RLS exige perfil admin). Informações de jogadores e conquistas devem ser confirmadas pela equipe antes de publicar. Preço vazio permanece “em breve”.
