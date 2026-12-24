# Setemei

> 7,5 é o limite. Não o ultrapasses.

Jogo de cartas Sete e Meio, com três formas de jogar:

- **Jogar neste telemóvel**: um só telemóvel, passado de mão em mão.
- **Criar sala**: recebes um código de 4 letras e cada um joga no seu telemóvel (estilo Kahoot).
- **Entrar**: lês o QR code da sala, abres o link de convite ou escreves o código.

React Native + Expo + TypeScript. As salas online usam o Supabase Realtime (plano gratuito), sem servidor próprio nem contas de utilizador.

## O que já faz (MVP completo)

- Baralho de 40 cartas (Ás–7, Valete, Dama, Rei × 4 naipes), baralhado em cada ronda com Fisher–Yates, sem cartas repetidas.
- Ás = 1, 2–7 = o número, J/Q/K = 0,5. Soma automática sem erros de vírgula flutuante.
- Turnos: pedir carta / parar, eliminação acima de 7,5, bloqueio automático em 7,5.
- Classificação, empates, ronda sem vencedor e ordem da ronda seguinte (vencedor(es) em último).
- 2 a 10 jogadores com nome, avatar e cor. Aviso de nomes repetidos, bloqueio de nomes vazios.
- Ordem da 1.ª ronda sorteada ou definida à mão.
- Partida guardada no dispositivo a cada jogada: se a app fechar, continuas onde estavas.
- Confirmação antes de sair para o menu, reiniciar a ronda ou terminar a partida.

### Extras

- **Ecrã de passagem do telemóvel** entre turnos: mostra de quem é a vez, o que o anterior fez e a pontuação a bater.
- **Risco de rebentar**: a probabilidade de a próxima carta te pôr acima de 7,5, calculada com as cartas que ainda estão no baralho (desligável).
- **Placar de vitórias e shots** (🥃 = rondas perdidas; quem ganha a ronda não bebe) e **resumo no fim da partida** com o rei da noite e quem bebeu mais.
- **Penalização opcional** (desligada por omissão): desafios sem álcool ou "um gole de qualquer bebida", sempre com botão para ignorar.
- Proteção contra duplo toque: não dá para tirar duas cartas sem querer nem passar a vez sem ver o resultado.
- Vibração ao pedir carta, fazer 7,5 ou rebentar (iOS/Android, desligável).
- Botão "voltar" do Android recua um passo em vez de fechar a app.
- Ícone, ícone adaptativo Android e favicon próprios.

## Salas online

**Como funciona.** O telemóvel de quem cria a sala é o "anfitrião": corre o motor de regras (o mesmo do modo local) e é a única fonte de verdade. Os outros telemóveis só enviam intenções ("pedir carta", "parar") e mostram o estado que recebem. A ligação é feita por um canal de *Broadcast* do Supabase Realtime (`setemei:<CÓDIGO>`), por isso não há tabelas nem nada a configurar no Supabase.

- A ordem do baralho nunca sai do telemóvel do anfitrião: os outros não conseguem espreitar a próxima carta.
- Cada telemóvel tem uma identidade e um segredo guardados localmente, por isso ninguém pode jogar em nome de outro, e quem fechar a app volta a entrar na mesma sala.
- Ações de turnos antigos são ignoradas (duplo toque, rede lenta).
- Presença: quem deixa de dar sinal durante 12 s aparece "sem ligação" e o anfitrião pode **saltar** o turno dessa pessoa.
- No lobby, o anfitrião pode **expulsar** jogadores. Nomes, avatares e cores repetidos são ajustados automaticamente.
- O anfitrião pode jogar ou ficar só como mesa (ex.: ligado a uma TV).
- Se o anfitrião fechar a app, a sala fica guardada no telemóvel dele e retoma ao abrir ("Voltar à sala").

- **Convite**: o lobby mostra um QR code e um botão para enviar o link (`…/?sala=QURF`), que abre a versão web com o código já preenchido.
- Se um telemóvel minimizar o browser, religa-se ao voltar. Enquanto o anfitrião estiver fora, os jogadores veem um aviso.

**Se as salas deixarem de ligar**: os projetos gratuitos do Supabase são pausados com pouca atividade na base de dados, e as salas não a usam. Reativa-se no painel do Supabase com *Resume project*. Para o evitar, `.github/workflows/supabase-ativo.yml` faz uma leitura à base de dados quatro vezes por dia; se falhar, o GitHub avisa por email. O GitHub desliga tarefas agendadas em repositórios públicos sem alterações há 60 dias: nesse caso, volta a ligá-la no separador Actions.

**Configuração.** Os dados do projeto Supabase estão em `.env` (ver `.env.example`):

```
EXPO_PUBLIC_SUPABASE_URL=https://<projeto>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

A chave *publishable/anon* é pública por natureza (vai dentro da app), por isso o `.env` está no repositório. **Nunca** pôr aqui a `service_role`/`secret`.
Sem estas variáveis, as salas funcionam em **modo local** (só entre separadores do mesmo browser), útil para desenvolver sem internet.

**Limites do plano gratuito do Supabase** (chegam bem para jogar com amigos; confirma os valores atuais em supabase.com/pricing): cerca de 200 ligações em simultâneo e 2 milhões de mensagens por mês. Cada sala usa cerca de 1 mensagem por segundo.

## Executar localmente

Requisitos: [Node.js 20+](https://nodejs.org), [VS Code](https://code.visualstudio.com) e a app **Expo Go** no telemóvel (App Store / Google Play).

```bash
cd setemei
npm install
npx expo start
```

- **Telemóvel**: lê o QR code com a câmara (iOS) ou com a Expo Go (Android). O PC e o telemóvel têm de estar na mesma rede. Se não estiverem, usa `npx expo start --tunnel`.
- **Browser**: carrega `w` no terminal (ou `npm run web`).
- **Emulador**: `a` (Android Studio) ou `i` (Xcode, só em macOS).

No VS Code: `File → Open Folder…` → pasta `setemei`, abre o terminal integrado (`Ctrl+'`) e corre os comandos acima. A extensão "Expo Tools" é opcional mas ajuda.

### Testes e verificações

```bash
npm test            # regras (inclui os casos obrigatórios do Prompt Mestre), salas e convites
npm run typecheck   # TypeScript em modo strict
```

## Testar uma partida com 3 jogadores

1. **Jogar** → escreve 3 nomes (ex.: Márcio, Ana, Rui). Toca no avatar para o mudar e na bolinha para mudar a cor.
2. **Continuar** → usa **Sortear ordem** ou as setas ▲▼ → **Começar ronda 1**.
3. Aparece "Vez de Márcio": toca no ecrã, pede cartas e **Parar** quando quiseres.
4. Se rebentares ou fizeres 7,5, o turno fecha sozinho: toca em **Passar a vez a…**.
5. No fim, vês a classificação, os eliminados e a **ordem da ronda 2** com o vencedor em último.
6. **Nova ronda** → confirma que o vencedor joga mesmo em último.
7. Fecha a app a meio de uma ronda e volta a abrir: aparece **Continuar partida**.

### Testar uma sala online

1. Telemóvel A: **Criar sala** → nome → **Criar sala**. Aparece o código (ex.: `QURF`).
2. Telemóveis B e C (com Expo Go, a ler o mesmo QR code): **Entrar com código** → código + nome → **Entrar**.
3. No A aparecem os jogadores. **Começar partida**: a ordem é sorteada e cada um joga no seu telemóvel quando chega a sua vez.
4. No fim da ronda, só o anfitrião tem **Nova ronda**. Confirma que o vencedor passa a jogar em último.

Sem vários telemóveis? Corre `npm run web` e abre 3 janelas do browser (uma em modo privado para cada jogador extra, para terem identidades diferentes).

## Pôr a versão web no ar

```bash
npm run export:web   # gera dist/
```

A pasta `dist/` serve em qualquer alojamento estático com HTTPS, na raiz ou num subcaminho (ex.: GitHub Pages em `/setemei/`). Os dados do Supabase são lidos do `.env` durante a geração.

No GitHub isto é automático: cada alteração na `main` passa pelos testes e publica o site (`.github/workflows/site.yml`).

## Preparar a instalação em iOS e Android

A forma mais simples é o EAS (serviço da Expo; o plano gratuito chega para builds ocasionais):

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android --profile preview   # gera um .apk para instalar diretamente
eas build --platform ios                          # precisa de conta Apple Developer (99 USD/ano)
```

Os identificadores já estão definidos em `app.json` (`pt.setemei.app`). Muda-os antes de publicar se quiseres outro domínio.
Para publicar nas lojas: `eas submit --platform android|ios`.

## Arquitetura

```
src/
  game/            Regras puras (sem React): podem correr num servidor no futuro modo online
    types.ts       Card, Player, Round, Match, RoundResult
    deck.ts        Baralho, valores, baralhamento (RNG injetável para testes)
    scoring.ts     Somas em "meios pontos", formatação pt-PT, probabilidades
    engine.ts      drawCard, stand, advance, computeResult, nextOrder, startNextRound
    __tests__/     Testes Jest
  online/          Salas online
    protocol.ts    Mensagens, códigos de sala, estado público (sem o baralho)
    host.ts        Lógica pura do anfitrião: entrar, jogar, expulsar, saltar, presença
    transport.ts   Interface de rede + transporte local (BroadcastChannel) e em memória
    supabaseTransport.ts  Supabase Realtime Broadcast
    reactions.ts   Reações rápidas
    invite.ts      Link de convite (QR code) e partilha
    visibility.ts  Regresso ao primeiro plano (religar)
    OnlineContext.tsx     Sessão (anfitrião ou jogador), heartbeat e persistência
  state/
    GameContext.tsx  useReducer + persistência; ações inválidas são ignoradas em segurança
    storage.ts       AsyncStorage versionado (localStorage na web)
  screens/         Home, Setup, Order, Table, Results, Rules, Settings
  ui/              Tema (cores, tipografia) e componentes (PlayingCard, ScoreMeter, Button…)
  i18n/pt.ts       Textos em português de Portugal
```

## Decisões tomadas onde a especificação era omissa

| Tema | Decisão | Porquê |
|---|---|---|
| Pontuação | Guardada em meios pontos inteiros (7,5 = 15) | Elimina qualquer erro de precisão por desenho. |
| Parar sem cartas | Não é possível: pede-se pelo menos uma carta | No jogo real todos recebem uma carta. Parar a 0 nunca faz sentido. |
| Parar | Fecha o turno e passa logo a vez | Poupa um toque por jogador. Rebentar ou fazer 7,5 mostra o resultado antes de passar. |
| Baralho esgotado | O jogador fica com a pontuação que tem (estado "Parou") | Só acontece com muitos jogadores; é a solução mais simples e justa. |
| Informação visível | Mostra o estado e a pontuação final de quem já jogou | Numa mesa real as cartas ficam à vista, e é isso que dá sentido à regra de o vencedor jogar em último. |
| Empate no 1.º lugar | Desempate só entre os empatados (mesmas regras, baralho novo, mesma ordem relativa). Novo empate → novo desempate. Na classificação final o vencedor do desempate aparece em 1.º e joga em último na ronda seguinte. | Regra pedida pelo Márcio (substitui "empate = todos ganham"). |
| Último jogador sem rivais | Em qualquer ronda (normal ou desempate), se todos os anteriores rebentaram, o último ganha sem jogar | Não faz sentido jogar quando já ganhou. Consequência: uma ronda nunca acaba sem vencedor. |
| Parar abaixo do melhor | Bloqueado: só se pode parar com pelo menos a melhor pontuação válida de quem já jogou. O último para sozinho quando passa toda a gente. | Pedido do Márcio: parar abaixo é perder de certeza, e o último não tem nada a ganhar em continuar. |
| Ronda dupla | A partir da 2.ª ronda, 20% de hipótese quando não sai a da morte (nunca duas seguidas); o desempate herda a dupla; perdedores contam 2 shots. Desligável. | Pedido do Márcio: mais tensão sem mexer nas regras do jogo. |
| Sons | Sintetizados (originais): WAV em assets/sfx no telemóvel, Web Audio na web. Respeitam o modo silencioso. Desligáveis com os confetes. | Sem ficheiros de terceiros nem downloads na web. |
| Mesa | Pontuação a bater no topo da mesa; ao tocar em "Começar" sai logo a 1.ª carta | Menos toques e cada jogador sabe logo o objetivo. |
| Empate na classificação | Ordenado pela ordem de jogo dessa ronda | Determinístico e coerente com a regra da ordem seguinte. |
| Eliminados | Ordenados do menor para o maior excesso | Quem rebentou "por menos" aparece primeiro. |
| Máximo de jogadores | 10 (`MAX_PLAYERS` em `engine.ts`) | Com 40 cartas, mais do que isso aumenta o risco de esgotar o baralho. |
| Nomes repetidos | Aviso, sem bloquear | O documento pede "avisar"; avatar e cor ajudam a distinguir. |
| Salas online | Anfitrião autoritário + Broadcast do Supabase, sem base de dados | Reutiliza o motor testado, zero lógica no servidor e o baralho fica escondido. Trocar de fornecedor é escrever outro `TransportFactory`. |
| Entrar a meio | Quem chega com a partida a decorrer fica a ver, recebe o último lugar da roda e joga na ronda seguinte, sem shots das rondas anteriores | Não mexe na ronda atual, o vencedor continua em último e ninguém ganha vantagem por chegar tarde. |
| Frases do fim da ronda | Cada telemóvel mostra a sua (`src/i18n/roundPhrases.ts`), sem masculino nem feminino e sem repetir na mesma partida até a lista acabar | A app não sabe com quem fala. Para juntar frases basta acrescentar linhas a essa lista. |
| Desistir | Perde a ronda na hora (conta como shot), fica de fora das seguintes e aparece em gigante em todos os telemóveis. Pode voltar na ronda seguinte. Se só sobrar um jogador, esse ganha logo | Pedido do Márcio. |
| Pausa | Acaba a ronda em curso e fica de fora até carregar em voltar, sem shots pelas rondas que falha; quando volta, retoma o seu lugar na roda | Não estraga a ronda atual e o vencedor continua em último. |
| Frases em ecrã inteiro | 5 segundos, sem se poder saltar | Pedido do Márcio: garantir que toda a gente lê. |
| Ordem das rondas | Roda fixa (`match.seats`), sorteada na 1.ª ronda. Começa quem está a seguir a quem ganhou (com desempate, a quem o ganhou). Sem vencedor, começa a mesma pessoa | Pedido do Márcio: a ordem roda sempre no mesmo sentido e o vencedor continua em último. |
| Mandar beber | Só nas salas: cada 7,5 certo (também em desempates) dá direito a mandar alguém beber 1 shot, que conta no placar. O direito não expira. Não se pode mandar beber quem está em pausa ou desistiu. Liga-se e desliga-se nas Definições do anfitrião, tal como as rondas duplas, a ronda da água e o tempo para jogar | Pedido do Márcio: cria vinganças sem mexer em quem ganha a ronda. |
| Ronda da morte | A partir da 10.ª ronda, 5% de hipótese, sorteada antes das outras; nunca se junta à dupla nem sai duas vezes seguidas; o desempate herda-a. Quem perde bebe um só shot, o mais forte da mesa, que conta 1 no placar. Nas salas é anunciada em ecrã inteiro. Desligável | Pedido do Márcio. |
| Ronda da água | Só nas salas: 12% das rondas que não saem duplas nem da morte, nunca duas seguidas; quem perde não soma shots | A noite dura mais. |
| Frases do grupo | Guardadas no telemóvel do anfitrião, enviadas aos outros no estado da sala e fixas desde o início da partida. Sai uma em cada três frases de fim de ronda | Não ficam no repositório, e todos os telemóveis têm de chegar à mesma frase. |
| Tempo para jogar | Só nas salas: 5 s sem nada, contagem de 5 a 0 e a vez passa, por decisão. Fica em pausa; sem cartas sai da ronda e perde-a (conta como shot), com cartas fica com os pontos. Quem já rebentou ou fez 7,5 só perde a vez. Mede o anfitrião; a contagem espera pelas frases em ecrã inteiro e recomeça se o telemóvel dele esteve parado | Pedido do Márcio. Se sair sem beber fosse possível, bastava não jogar para fugir ao shot. |
| Imagem da noite | Desenhada em canvas no próprio telemóvel e partilhada pelo menu do sistema; na app nativa é texto | Sem servidor nem dependências novas. |
| Reações | 😂 🔥 🥃 😭 🖕 vão diretas a todos os telemóveis, sem passar pelo anfitrião nem ficar guardadas | São só animação: perder uma não estraga nada. |
| Turno fechado online | Quem rebenta ou faz 7,5 toca em "Passar a vez" no seu telemóvel; o anfitrião pode saltar se a pessoa se distrair | Cada um vê o seu resultado sem a vez fugir debaixo do dedo. |
| Navegação | Máquina de estados própria em vez de Expo Router | O fluxo é linear e não há links profundos; menos dependências. Fácil de migrar se o modo online o exigir. |
| Arranque | Abre sempre no menu, com "Continuar partida" se houver uma guardada | Evita cair a meio de um turno sem contexto. |

## Próximos passos sugeridos

Por ordem de valor/esforço: histórico de partidas e estatísticas → sons (com opção de desligar) → passar o papel de anfitrião se ele sair → variantes de regras.
