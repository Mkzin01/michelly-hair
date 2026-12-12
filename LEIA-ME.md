# Michelly Hair · Cartão de fidelização

Web app para o telemóvel. Não se instala nada e não tem mensalidade. As clientes ficam guardadas na conta da Michelly no Supabase (plano grátis).

| Ficheiro | Para quê |
|---|---|
| `index.html` + `app.js` | **Painel da cabeleireira** (login + PIN) |
| `supabase.sql` | Cria a tabela, as regras de acesso e a função do cartão no Supabase |
| `og-cartao.png` | Imagem pequena que aparece na pré-visualização do link no WhatsApp |
| `c.html` | **Cartão da cliente** e **vale-oferta** (abertos pelo link do WhatsApp) |
| `salao.js` | Dados fixos do salão (telemóvel, Instagram, link do Google). O que estiver aqui não vai no link, que fica mais curto |
| `cartao.html` | Só reencaminha os links antigos para `c.html` |
| `style.css`, `logo.jpg`, `mono.jpg`, `icon-*.png`, `favicon.png`, `manifest.webmanifest` | Estilo claro ao estilo iPhone, com animações, e a logo Michelly Hair |

## 1. Publicar grátis (uma vez, 5 minutos)

**Opção A: Netlify (a mais simples)**
1. Entra em <https://app.netlify.com/drop> e cria uma conta grátis.
2. Arrasta **a pasta inteira** para a página.
3. Fica com um endereço do tipo `https://michelly-hair.netlify.app`. Em *Site settings → Change site name* podes escolher o nome.

**Opção B: GitHub Pages**: cria um repositório, envia os ficheiros e ativa *Settings → Pages*.

O endereço tem de ser `https://` (os dois serviços já o são).

## 2. Supabase (uma vez)
1. **SQL Editor → New query**: cola o conteúdo de `supabase.sql` e carrega em *Run*.
2. **Authentication → URL Configuration → Site URL**: `https://mkzin01.github.io/michelly-hair/`
3. **Authentication → Users → Add user → Send invitation**: o email da Michelly. Ela abre o email e escolhe a palavra-passe.
4. **Authentication → Sign In / Providers**: desliga *Allow new users to sign up* (só a Michelly entra).

## 3. Primeira utilização (no telemóvel da Michelly)
1. Abre `https://<o-teu-site>/index.html` no **Safari** (iPhone) ou no **Chrome** (Android) e entra com o email e a palavra-passe. As clientes que já estavam no telemóvel passam sozinhas para a conta.
2. Se for a primeira vez, preenche o nome do salão, o telemóvel e o Instagram, e escolhe um PIN (fecha o painel quando o telemóvel fica pousado).
3. Adiciona ao ecrã inicial (Partilhar → *Adicionar ao ecrã principal*) para ficar como uma app.
4. Em **Mais → Definições**, cola o link de avaliação do Google (Perfil da Empresa no Google → *Pedir avaliações*).

## 4. O dia a dia
- **Ao fechar a conta**: **+ Carimbo** → escolhe a cliente → serviço e valor → *Enviar cartão por WhatsApp*.
- **Ecrã Hoje** (abre-o todas as manhãs): agenda do dia, lembretes para amanhã, **clientes a chamar de volta**, aniversários do mês e clientes perdidas. Cada botão abre o WhatsApp com a mensagem já escrita: é só carregar em Enviar.
- **Tenho vaga**: escreves "amanhã às 15h" e envias às clientes mais perto da data de manutenção (as Douradas aparecem primeiro).

## Regras incluídas
- 5 visitas de €30 ou mais = um prémio à escolha: hidratação profunda Truss, escova grátis ou €25 de desconto num procedimento acima de €100. O cartão recomeça depois de o oferecer.
- Manutenção: coloração 5 semanas, madeixas/balayage 8, alisamento 12, tratamento 4, corte 6. A partir da 3.ª visita conta o ritmo real de cada cliente.
- Cliente Dourada a partir de 10 visitas (prioridade na agenda e nas vagas).
- Indicação: a amiga diz o código e as duas ganham 1 carimbo.
- Recuperar: aparecem as clientes sem visitas há mais de 3 meses.

## Privacidade e RGPD
- A lista de clientes fica na **conta da Michelly no Supabase** (servidor na UE, Irlanda), com uma cópia no dispositivo para funcionar sem rede. As regras de acesso da base de dados só deixam a conta dela ler e alterar os dados. O painel tem ainda um PIN.
- O link da cliente leva **só os dados dela** (nome, carimbos, histórico, próxima marcação). A ficha técnica (fórmula, alergias, preferências) **nunca** sai do painel.
- Ao adicionar uma cliente, é preciso registar o consentimento. Há um botão que envia o pedido por WhatsApp. As clientes que não aceitam mensagens não aparecem nas listas para chamar.
- Na ficha da cliente: *Exportar dados* (direito de acesso) e *Apagar cliente* (direito ao esquecimento).
- O cartão não usa Google Fonts nem rastreadores.

## ⚠️ Importante
- Para usar noutro telemóvel ou computador basta entrar com o mesmo email e palavra-passe.
- Uma **cópia de segurança** em ficheiro de vez em quando (Mais → *Fazer cópia de segurança*) continua a ser boa ideia.
- No plano grátis, o Supabase põe o projeto em pausa se ninguém o usar durante 7 dias. Se acontecer, reativa-se no painel do Supabase.
- O link do cartão é curto (ex.: `/c#Ab3xK9q`) e está sempre atualizado: a cliente pode guardá-lo e voltar a abri-lo quando quiser. Se apagares a cliente, o link deixa de funcionar.
- O WhatsApp gratuito não permite envios automáticos. Por isso a app prepara cada mensagem e basta um toque para enviar.
