# Golaço Arena — modo online (protótipo)

Esta versão acrescenta salas por código de 6 caracteres e busca automática 1 contra 1. Cada pessoa escolhe seu time na tela inicial e depois seleciona Jogar online. O primeiro jogador/sala define duração e é o anfitrião da simulação. Cada jogador tem seus próprios controles de teclado ou toque. No fim, retorne ao menu para iniciar outra partida.

## Requisitos

- Node.js 20.19+ (ou versão 22.12+), npm e um servidor acessível por HTTPS com suporte a WebSocket.
- O frontend e o servidor WebSocket precisam estar no MESMO domínio, por exemplo https://seu-site.exemplo/ e wss://seu-site.exemplo/online.
- Um serviço apenas de arquivos estáticos, como um upload simples no Netlify, não executa o servidor deste modo.

## Rodar

```sh
npm ci --include=dev
npm run build
npm start
```

Acesse http://localhost:3000 em dois navegadores. O servidor aceita a variável PORT. A rede precisa permitir WebSockets.

## Publicação em serviço Node (exemplo: Render)

1. Coloque o conteúdo descompactado em um repositório Git, sem node_modules nem arquivos secretos.
2. No Render, crie um Web Service a partir do repositório. Confirme se o plano disponível é gratuito para sua conta.
3. Build command: `npm ci --include=dev && npm run build`
4. Start command: `npm start`
5. Abra o endereço HTTPS do serviço e teste com duas pessoas. Para um domínio próprio, conecte-o nas configurações do serviço e configure o DNS conforme as instruções da plataforma.

## Limitações importantes

- Implementação inicial para testes, sem contas, ranking, moderação, reconexão ou proteção contra trapaças.
- A partida é simulada no navegador do anfitrião: fechar a aba, perder conexão ou deixar o navegador suspender a aba interrompe ou prejudica a partida; pode haver atraso visual para o convidado.
- Salas e fila ficam somente na memória de uma única instância. Reiniciar o servidor apaga tudo; múltiplas instâncias precisam de coordenação compartilhada.
- Se alguém se desconectar, é preciso voltar ao menu e formar outra sala. A revanche não é sincronizada.
- Em hospedagens gratuitas, serviço pode adormecer ou apresentar limites; confirme as condições atuais da plataforma.
- Para uso público em escala é necessário reforçar validação, limites de conexão e tráfego, autenticação, proteção contra abuso e realizar testes reais em diferentes redes e aparelhos.
