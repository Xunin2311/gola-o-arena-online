# Golaço Arena — modo online e artilheiros

## Como jogar

O botão Jogar online abre o lobby. Cada pessoa informa um apelido e escolhe 1 contra 1 ou 4 contra 4. O criador de uma sala pode compartilhar seu código ou entrar na busca automática. No 4v4 são 8 pessoas: a ordem de entrada alterna entre os dois times. Cada pessoa controla um jogador de linha fixo; os goleiros continuam sendo controlados pela CPU. Os dois primeiros jogadores definem os times. Quem cria define duração da partida. Se alguém se desconectar, todos precisam voltar ao menu.

No 4v4, o botão de passe passa a bola, mas não troca o atleta controlado. No 1v1, continua a troca existente. No menu, Ranking de artilheiros mostra os gols de jogadores online. Gols da CPU e gols contra não somam. Quem realizou o último toque controlado válido recebe o gol. Não há login: apelidos iguais compartilham pontuação e qualquer pessoa pode usar qualquer apelido.

## Rodar localmente

Node.js 20.19+ ou 22.12+, npm:

```
npm ci --include=dev
npm run build
npm start
```

O serviço escuta PORT ou 3000. O frontend e WebSocket precisam estar no mesmo domínio. O servidor em tempo real é necessário; o envio de arquivos estáticos do Netlify não o executa.

## Atualizar um site existente no Render

1. Descompacte o ZIP. Na pasta golaco-arena estão package.json, package-lock.json, index.html, src/ e server/.
2. No repositório GitHub conectado ao Render, use Add file > Upload files e envie TODOS os conteúdos da pasta, mantendo src/ e server/ na raiz do repositório; aceite substituir arquivos existentes e faça Commit changes. Não envie o ZIP fechado nem coloque a pasta golaco-arena como um subdiretório adicional.
3. No serviço Render, confirme build `npm ci --include=dev && npm run build`, start `npm start`, e NODE_VERSION=22. O deploy deve começar automaticamente se auto deploy estiver habilitado; caso contrário escolha Manual Deploy para a versão mais recente.
4. Espere status Live e abra o mesmo endereço. Atualize a página em todos os aparelhos.

## Salvar o ranking após reinícios

SEM banco de dados configurado, a tabela usa memória temporária e se apaga ao reiniciar o serviço. A tabela mostra esse estado explicitamente. Pontos temporários não são automaticamente transferidos para um banco quando o banco for conectado.

Para persistência, configure um banco PostgreSQL e defina DATABASE_URL no serviço web, sem compartilhar a URL (ela inclui a senha). Exemplo no Render:

1. No painel do Render, crie New > Postgres. Selecione a mesma região do Web Service. Confira o plano e as condições antes de criar.
2. Quando estiver pronto, copie a Internal Database URL nas informações do banco.
3. Abra seu Web Service > Environment; adicione DATABASE_URL = a URL interna e salve/reimplante. NÃO publique a URL no GitHub nem envie-a no chat.
4. Aguarde o deploy; em Ranking deve aparecer 'Tabela salva no banco de dados'. O servidor cria a tabela automaticamente, então a conta precisa ter permissão para criar tabelas.
5. O banco gratuito do Render expira após 30 dias: após expiração há período limitado para migrar/contratar plano, depois dados são apagados. Consulte https://render.com/docs/free para condições atuais. Um banco gratuito de outro provedor pode exigir SSL e ter suas próprias condições.

## Limitações / segurança

- Protótipo testado com 8 navegadores locais, não foi validado em oito dispositivos/remotamente; pode haver atraso no 4v4.
- A simulação acontece no navegador do anfitrião; se fechar, suspender ou perder conexão, a partida é encerrada/prejudicada. Sem reconexão.
- Sem contas ou autenticação e sem proteção contra falsificação de placar, bots ou trapaças. Não usar o ranking para premiações.
- Fila e salas usam a memória de uma única instância; reinícios e múltiplas instâncias não compartilham salas.
- Na versão temporária, qualquer reinício apaga ranking. Postgres mantém os dados entre reinícios mas depende da disponibilidade e das regras do plano.
- Para uso público em escala, implementar validação no servidor, limitação de tráfego, segurança, backups e testes de carga.

## Atualização: melhorias de fluidez para convidados

A versão atual transmite apenas dados de jogador necessários ao desenho, atualiza a rede aproximadamente 30 vezes por segundo e usa interpolação por quadro no navegador do convidado para reduzir saltos visuais. Há um pequeno atraso de suavização (cerca de 70 ms, além da rede); comandos continuam dependendo da ida e volta pela internet e da simulação no anfitrião. Congestionamento, dispositivo lento, distância, Wi-Fi, suspensão de aba ou sobrecarga do servidor ainda podem causar atraso. É importante testar em redes e aparelhos reais.

As melhorias não exigem alterar o esquema do banco nem a variável DATABASE_URL. Após atualizar os arquivos no GitHub, confirme o deploy no mesmo serviço. Atualizar reinicia o serviço: ranking só será preservado se o banco persistente já estiver configurado. As partidas em andamento serão desconectadas.

## Revisão de conexão — menor variação de movimento

Os estados usam o relógio do anfitrião e um buffer de reprodução adaptativo para suavizar oscilações de tempo de chegada, evitando tratar pacotes em rajada como se tivessem sido produzidos ao mesmo tempo. O buffer começa com cerca de 70 ms e pode aumentar em conexões instáveis, trocando uma parte de responsividade por menos saltos. As mudanças de teclado/toque do convidado são enviadas imediatamente, com repetição periódica para segurança. O placar 'Conexão ao servidor' na partida mostra o tempo de ida e volta entre aquele dispositivo e o serviço WebSocket, não a latência completa entre jogadores.

Limitações: o anfitrião ainda executa a simulação e o caminho de comandos do convidado é convidado → servidor → anfitrião; os estados fazem o caminho de volta. O modo não é um servidor autoritativo regional, nem aplica previsão local completa. Conexões distantes, perda de pacotes ou pausas longas ainda podem causar atraso e correções visíveis. Se uma atualização não mostrar o indicador, confirme que todos abriram o site após o deploy e atualize a página. Os testes incluíram partidas em navegadores locais e atraso variável simulado de 20–110 ms, mas não substituem testes em dispositivos e redes reais.
